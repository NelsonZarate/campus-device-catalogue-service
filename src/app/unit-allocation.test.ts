import { describe, it, expect, vi } from 'vitest';
import { demoInventory } from '../../scripts/seed';
import { ConcurrencyConflictError } from '../domain/errors';
import { FakeDeviceRepo } from '../infra/fake-device-repo';
import { allocateUnit, InventoryNotFoundError, releaseUnit } from './unit-allocation';

const request = { modelId: 'eos-r6', deviceId: 'eos-r6-01', loanId: 'loan-1' };
function inventory() {
  const { models, devices } = demoInventory();
  return new FakeDeviceRepo(models, devices);
}

describe('Unit allocation and release', () => {
  it('reserves and releases with a new ETag and restores the stock count', async () => {
    const repo = inventory();
    const before = await repo.findPhysicalDeviceById(request.deviceId, request.modelId);
    const reserved = await allocateUnit(repo, request);
    expect(reserved.etag).not.toBe(before.etag);
    expect(await repo.countAvailableByModelId(request.modelId)).toBe(0);
    const released = await releaseUnit(repo, request);
    expect(released).toMatchObject({ status: 'available', currentLoanId: null });
    expect(released.etag).not.toBe(reserved.etag);
    expect(await repo.countAvailableByModelId(request.modelId)).toBe(1);
  });

  it('does not release a new reservation when an earlier loan retries', async () => {
    const repo = inventory();
    await allocateUnit(repo, request);
    await releaseUnit(repo, request);
    await allocateUnit(repo, { ...request, loanId: 'new-loan' });
    await expect(releaseUnit(repo, request)).rejects.toThrow(ConcurrencyConflictError);
    expect(await repo.countAvailableByModelId(request.modelId)).toBe(0);
  });

  it('allows a return after the model is withdrawn but prevents new bookings', async () => {
    const { models, devices } = demoInventory();
    const unit = devices.find((d) => d.id === request.deviceId);
    const repo = new FakeDeviceRepo(
      models.map((m) => ({ ...m, isActive: false })),
      [{ ...unit, status: 'loaned', currentLoanId: request.loanId }]
    );
    expect((await releaseUnit(repo, request)).status).toBe('available');
    await expect(allocateUnit(repo, request)).rejects.toThrow(InventoryNotFoundError);
  });

  it('preserves maintenance stock', async () => {
    await expect(allocateUnit(inventory(), { modelId: 'h4n-pro', loanId: 'loan' })).rejects.toThrow(
      ConcurrencyConflictError
    );
  });

  it('never falls back to upsert when the ETag is absent', async () => {
    const repo = inventory();
    const unit = await repo.findPhysicalDeviceById(request.deviceId, request.modelId);
    vi.spyOn(repo, 'findPhysicalDeviceById').mockResolvedValue({ ...unit, etag: undefined });
    const save = vi.spyOn(repo, 'savePhysicalDevice');
    await expect(allocateUnit(repo, request)).rejects.toThrow('Missing inventory ETag');
    expect(save).not.toHaveBeenCalled();
  });

  it('uses the second free unit after a race and does not allocate twice on replay', async () => {
    const repo = inventory();
    const first = { modelId: 'ipad-air', loanId: 'a' };
    const second = { ...first, loanId: 'b' };
    const [a, b] = await Promise.all([allocateUnit(repo, first), allocateUnit(repo, second)]);
    expect(a.id).not.toBe(b.id);
    expect(await allocateUnit(repo, first)).toEqual(a);
    expect(await repo.countAvailableByModelId(first.modelId)).toBe(0);
  });
});
