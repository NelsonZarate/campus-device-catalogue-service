import type {
  DeviceCatalogueItem,
  DeviceModel,
  PhysicalDevice,
} from './device.model';

/**
 * Domain Port: Data access contract for device models and physical units,
 * including optimistic concurrency via ETags.
 */
export interface IDeviceRepository {
  listModels(): Promise<DeviceModel[]>;
  findModelById(modelId: string): Promise<DeviceModel | null>;
  saveModel(model: DeviceModel): Promise<DeviceModel>;

  listPhysicalDevices(): Promise<PhysicalDevice[]>;
  findPhysicalDevicesByModelId(modelId: string): Promise<PhysicalDevice[]>;
  findAvailablePhysicalDevicesByModelId(modelId: string): Promise<PhysicalDevice[]>;
  findPhysicalDeviceById(deviceId: string, modelId: string): Promise<PhysicalDevice | null>;
  savePhysicalDevice(device: PhysicalDevice, expectedEtag?: string): Promise<PhysicalDevice>;
  countAvailableByModelId(modelId: string): Promise<number>;
}

/** Legacy alias preserved while migrating existing imports to {@link IDeviceRepository}. */
export type DeviceRepo = IDeviceRepository;

/** Input options for listing catalogue items with stock visibility rules. */
export interface DeviceCatalogueQuery {
  isAuthenticated: boolean;
  category?: string;
  modelId?: string;
}

/** Application output containing device models with calculated stock counts. */
export type DeviceListItemResponse = DeviceCatalogueItem[];