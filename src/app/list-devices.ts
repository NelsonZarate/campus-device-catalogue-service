import { DeviceListItem, DeviceRepo } from '../domain/device-repo';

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
): Promise<DeviceListItem[]> {
  const models = await deps.deviceRepo.listModels();
  const activeModels = models.filter((m) => m.isActive);

  if (!query.isAuthenticated) {
    return activeModels.map((m) => ({
      id: m.id,
      modelId: m.modelId,
      brand: m.brand,
      model: m.name,
      category: m.category
    }));
  }

  const physicalDevices = await deps.deviceRepo.listPhysicalDevices();

  const availableByModelId = new Map<string, number>();
  for (const device of physicalDevices) {
    if (device.status === 'available') {
      const current = availableByModelId.get(device.modelId) ?? 0;
      availableByModelId.set(device.modelId, current + 1);
    }
  }

  return activeModels.map((m) => ({
    id: m.id,
    modelId: m.modelId,
    brand: m.brand,
    model: m.name,
    category: m.category,
    availableUnits: availableByModelId.get(m.modelId) ?? 0
  }));
}
