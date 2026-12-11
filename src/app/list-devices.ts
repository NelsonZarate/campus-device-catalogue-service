import { DeviceRepo, DeviceListItemResponse } from '../domain/device-repo';
import { DeviceCatalogueItem } from '../domain/device.model';

/**
 * Application Use Case dependencies: injected Domain Ports.
 * Enables testing with FakeDeviceRepo and production with CosmosDeviceRepo.
 */
export interface ListDevicesDeps {
  deviceRepo: DeviceRepo;
}

/**
 * Input query parameters for the list devices use case.
 */
export interface ListDevicesQuery {
  isAuthenticated: boolean;
}

/**
 * Application Use Case: Lists device models with optional stock aggregation.
 *
 * Business Rules:
 * - Returns only active device models (isActive === true).
 * - Unauthenticated requests: basic model info without availability.
 * - Authenticated requests: includes availableUnits from physical device count.
 *
 * @param deps - Injected dependencies (DeviceRepo implementation).
 * @param query - Request context including authentication state.
 * @returns Device list items with availability for authenticated callers.
 * @throws Propagates errors from DeviceRepo implementations.
 */
export async function listDevices(
  deps: ListDevicesDeps,
  query: ListDevicesQuery
): Promise<DeviceListItemResponse> {
  const models = await deps.deviceRepo.listModels();
  const physicalDevices = await deps.deviceRepo.listPhysicalDevices();

  // Pre-compute totals and available counts from PhysicalDevices
  const totalByModelId = new Map<string, number>();
  const availableByModelId = new Map<string, number>();

  for (const device of physicalDevices) {
    const total = totalByModelId.get(device.modelId) ?? 0;
    totalByModelId.set(device.modelId, total + 1);

    if (device.status === 'available') {
      const current = availableByModelId.get(device.modelId) ?? 0;
      availableByModelId.set(device.modelId, current + 1);
    }
  }

  const activeModels = models.filter((m) => m.isActive);

  if (!query.isAuthenticated) {
    // For unauthenticated users, show totalUnits (from PhysicalDevices) but no availability
    const result: DeviceListItemResponse = [];
    for (const m of activeModels) {
      result.push({
        id: m.id,
        modelId: m.modelId,
        brand: m.brand,
        model: m.name,
        category: m.category,
        totalUnits: totalByModelId.get(m.modelId) ?? 0,
        availableUnits: 0,
      });
    }
    return result;
  }

  // Build response for authenticated users
  const result: DeviceListItemResponse = [];
  for (const m of activeModels) {
    result.push({
      id: m.id,
      modelId: m.modelId,
      brand: m.brand,
      model: m.name,
      category: m.category,
      totalUnits: totalByModelId.get(m.modelId) ?? 0,
      availableUnits: availableByModelId.get(m.modelId) ?? 0,
    });
  }

  return result;
}
