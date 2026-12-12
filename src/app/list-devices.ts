import type {
  DeviceCatalogueQuery,
  DeviceListItemResponse,
  IDeviceRepository,
} from '../domain/device-repo';

/** Repository port shared by Cosmos DB and the in-memory test adapter. */
export interface ListDevicesDeps {
  deviceRepo: IDeviceRepository;
}

/** List active models matching both optional filters. Only verified callers need inventory reads. */
export async function listDevices(
  { deviceRepo }: ListDevicesDeps,
  { isAuthenticated, category, modelId }: DeviceCatalogueQuery
): Promise<DeviceListItemResponse> {
  const models = modelId
    ? [await deviceRepo.findModelById(modelId)]
    : await deviceRepo.listModels();

  const items = models
    .filter((m) => m?.isActive && (!category || m.category === category))
    .map(({ id, modelId, brand, name, category }) => ({
      id,
      modelId,
      brand,
      model: name,
      category,
    }));

  if (!isAuthenticated || items.length === 0) return items;

  const devices = modelId
    ? await deviceRepo.findPhysicalDevicesByModelId(modelId)
    : await deviceRepo.listPhysicalDevices();
  const stock = new Map<string, { totalUnits: number; availableUnits: number }>();
  for (const device of devices) {
    const counts = stock.get(device.modelId) ?? { totalUnits: 0, availableUnits: 0 };
    counts.totalUnits++;
    if (device.status === 'available') counts.availableUnits++;
    stock.set(device.modelId, counts);
  }
  return items.map((item) => ({
    ...item,
    ...(stock.get(item.modelId) ?? { totalUnits: 0, availableUnits: 0 }),
  }));
}
