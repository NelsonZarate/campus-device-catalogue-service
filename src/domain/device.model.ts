export type DeviceCategory = 'laptop' | 'tablet' | 'camera' | 'audio' | 'accessory';

export type PhysicalDeviceStatus =
  | 'available'
  | 'reserved'
  | 'loaned'
  | 'maintenance'
  | 'retired';


/**
 * Domain Entity: DeviceModel.
 * Represents a device model in the catalogue (e.g., "MacBook Pro 14").
 * Partition Key in Cosmos DB: `/modelId`.
 * Stored in `DeviceInventoryDB` container `DeviceModels`.
 */
export interface DeviceModel {
  /** Unique identifier of the device model document. */
  id: string;
  /** Business-facing model identifier used as partition key and lookup key. */
  modelId: string;
  /** Human-readable model name. */
  name: string;
  /** Manufacturer brand (e.g., Apple, Dell, Canon). */
  brand: string;
  /** Category classification for filtering and grouping. */
  category: DeviceCategory;
  /** Detailed description of the model capabilities. */
  description: string;
  /** Optional URL to a product image. */
  imageUrl?: string;
  /** Technical specifications as key-value pairs. */
  specs: Record<string, string>;
  /** Maximum default loan duration in days for this model. */
  maxLoanDays: number;
  /** Total number of physical units across all statuses. */
  totalUnits: number;
  /** Number of physical units currently in 'available' status. */
  availableUnits: number;
  /** Whether the model is active and visible in the catalogue. */
  isActive: boolean;
  /** ISO 8601 creation timestamp. */
  createdAt: string;
  /** ISO 8601 last update timestamp. */
  updatedAt: string;
  /** Cosmos DB optimistic concurrency ETag. */
  _etag?: string;
}


/**
 * Domain Entity: PhysicalDevice.
 * Represents a single physical unit belonging to a DeviceModel.
 * Partition Key in Cosmos DB: `/modelId`.
 * Stored in `DeviceInventoryDB` container `PhysicalDevices`.
 */
export interface PhysicalDevice {
  /** Unique identifier of the physical device document. */
  id: string;
  /** Reference to the parent DeviceModel.modelId (partition key). */
  modelId: string;
  /** Manufacturer serial number. */
  serialNumber: string;
  /** Campus asset tag for physical tracking. */
  assetTag: string;
  /** Current lifecycle status of the unit. */
  status: PhysicalDeviceStatus;
  /** Physical condition assessment. */
  condition: 'new' | 'good' | 'fair' | 'damaged';
  /** Physical location on campus (e.g., "Building A - Room 101"). */
  location: string;
  /** Active LoanReservation.id if currently loaned; null otherwise. */
  currentLoanId?: string | null;
  /** Optional staff notes about the unit. */
  notes?: string;
  /** ISO 8601 creation timestamp. */
  createdAt: string;
  /** ISO 8601 last update timestamp. */
  updatedAt: string;
  /** Cosmos DB optimistic concurrency ETag. */
  _etag?: string;
}
