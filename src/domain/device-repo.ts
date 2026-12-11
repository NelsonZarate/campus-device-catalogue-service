import { DeviceCategory, DeviceModel, DeviceCatalogueItem, PhysicalDevice } from './device.model';

/**
 * Domain Port: Abstract data access for device models and physical devices.
 * Implemented by Infrastructure Adapters (Cosmos DB, Fake for tests).
 */
export interface DeviceRepo {
  listModels(): Promise<DeviceModel[]>;
  listPhysicalDevices(): Promise<PhysicalDevice[]>;
}

/**
 * Domain Use Case: Computes real-time stock availability from PhysicalDevices.
 */
export interface DeviceCatalogueQuery {
  isAuthenticated: boolean;
}

/**
 * Application Use Case output: device models with calculated stock counts.
 */
export type DeviceListItemResponse = DeviceCatalogueItem[];
