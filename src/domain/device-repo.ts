import { DeviceCategory, DeviceModel, PhysicalDevice } from '../models/device.model';

/**
 * Domain DTO: Response model for listing devices in the catalog.
 * Used by Application Use Cases to return a unified view of device models.
 */
export interface DeviceListItem {
  id: string;
  modelId: string;
  brand: string;
  model: string;
  category: DeviceCategory;
  availableUnits?: number;
}

/**
 * Domain Port: Abstract data access for device models and physical devices.
 * Implemented by Infrastructure Adapters (Cosmos DB, Fake for tests).
 */
export interface DeviceRepo {
  listModels(): Promise<DeviceModel[]>;
  listPhysicalDevices(): Promise<PhysicalDevice[]>;
}
