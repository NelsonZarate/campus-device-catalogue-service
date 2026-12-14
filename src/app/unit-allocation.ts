import type { IDeviceRepository } from '../domain/device-repo';
import type { PhysicalDevice } from '../domain/device.model';
import { ConcurrencyConflictError } from '../domain/errors';

/** Missing or inactive inventory is not offered for reservation. */
export class InventoryNotFoundError extends Error {}

/** A reservation is created by Loan. Catalogue only keeps its reference. */
export interface AllocationRequest {
  modelId: string;
  loanId: string;
  deviceId?: string;
}

function saveUnit(repo: IDeviceRepository, unit: PhysicalDevice, loanId: string | null) {
  // The repository uses upsert without an ETag. Never take that path for stock changes.
  if (!unit.etag?.trim()) throw new Error('Missing inventory ETag');
  return repo.savePhysicalDevice(
    {
      ...unit,
      currentLoanId: loanId,
      status: loanId === null ? 'available' : 'reserved',
      updatedAt: new Date().toISOString(),
    },
    unit.etag
  );
}

/** Reserve a specific unit or choose one in the requested model partition. */
export async function allocateUnit(
  repo: IDeviceRepository,
  { modelId, loanId, deviceId }: AllocationRequest
) {
  const model = await repo.findModelById(modelId);
  if (!model?.isActive) throw new InventoryNotFoundError();

  const units = deviceId
    ? [await repo.findPhysicalDeviceById(deviceId, modelId)]
    : await repo.findPhysicalDevicesByModelId(modelId);
  if (deviceId && !units[0]) throw new InventoryNotFoundError();

  const existing = units.find((unit) => unit?.currentLoanId === loanId);
  if (existing?.status === 'reserved') return existing;
  if (existing) throw new ConcurrencyConflictError();

  // A stable order makes concurrent requests for the same loan target the same unit.
  const available = units
    .filter((unit) => unit?.status === 'available' && unit.currentLoanId === null)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const unit of available) {
    try {
      return await saveUnit(repo, unit, loanId);
    } catch (error) {
      if (!(error instanceof ConcurrencyConflictError) || deviceId) throw error;
      const latest = await repo.findPhysicalDeviceById(unit.id, modelId);
      if (latest?.currentLoanId === loanId && latest.status === 'reserved') return latest;
      if (!latest?.currentLoanId || latest.currentLoanId === loanId) throw error;
    }
  }
  throw new ConcurrencyConflictError();
}

/** Release a reservation or returned loan only if the unit still belongs to it. */
export async function releaseUnit(
  repo: IDeviceRepository,
  { modelId, loanId, deviceId }: Required<AllocationRequest>
) {
  const unit = await repo.findPhysicalDeviceById(deviceId, modelId);
  if (!unit) throw new InventoryNotFoundError();
  if (unit.currentLoanId !== loanId || !['reserved', 'loaned'].includes(unit.status)) {
    throw new ConcurrencyConflictError();
  }
  return saveUnit(repo, unit, null);
}
