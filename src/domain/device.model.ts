/** Device categories for filtering and grouping in the catalogue. */
export type DeviceCategory = 'laptop' | 'tablet' | 'camera' | 'audio' | 'accessory';

/** Physical condition assessment of a unit. */
export type DeviceCondition = 'new' | 'good' | 'fair' | 'damaged';

/** Current lifecycle status of a physical device unit. */
export type PhysicalDeviceStatus = 'available' | 'reserved' | 'loaned' | 'maintenance' | 'retired';

/**
 * Domain Entity: DeviceModel.
 * Represents a device model in the catalogue (e.g., "MacBook Pro 14").
 * Stored in `DeviceInventoryDB` container `DeviceModels`.
 * Partition Key in Cosmos DB: `/modelId`.
 *
 * NOTE: totalUnits and availableUnits are NOT stored here to avoid
 * cross-container transaction issues. They are calculated in real-time
 * from PhysicalDevices container.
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
  /** Whether the model is active and visible in the catalogue. */
  isActive: boolean;
  /** ISO 8601 creation timestamp. */
  createdAt: string;
  /** ISO 8601 last update timestamp. */
  updatedAt: string;
  /** Cosmos DB optimistic concurrency ETag (maps to _etag in storage). */
  etag?: string;
}

/**
 * Domain Entity: PhysicalDevice.
 * Represents a single physical unit belonging to a DeviceModel.
 * Stored in `DeviceInventoryDB` container `PhysicalDevices`.
 * Partition Key in Cosmos DB: `/modelId`.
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
  condition: DeviceCondition;
  /** Physical location on campus (e.g., "Building A - Room 101"). */
  location: string;
  /** ID of the active LoanReservation if currently loaned or reserved. */
  currentLoanId: string | null;
  /** Optional staff notes about the unit. */
  notes?: string;
  /** ISO 8601 creation timestamp. */
  createdAt: string;
  /** ISO 8601 last update timestamp. */
  updatedAt: string;
  /** Cosmos DB optimistic concurrency ETag (maps to _etag in storage). */
  etag?: string;
}

/**
 * DTO returned to clients after calculating real-time stock from PhysicalDevices.
 * Not persisted; built in the application layer from PhysicalDevice queries.
 */
export interface DeviceCatalogueItem {
  /** Unique identifier of the device model document. */
  id: string;
  /** Business-facing model identifier. */
  modelId: string;
  /** Human-readable model name. */
  model: string;
  /** Manufacturer brand. */
  brand: string;
  /** Category classification. */
  category: DeviceCategory;
  /** Total number of physical units across all statuses. */
  totalUnits: number;
  /** Number of units currently in 'available' status. */
  availableUnits: number;
}