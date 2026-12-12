/** Device categories for filtering and grouping in the catalogue. */
export const deviceCategories = ['laptop', 'tablet', 'camera', 'audio', 'accessory'] as const;

/** A supported device category. */
export type DeviceCategory = (typeof deviceCategories)[number];

/** Physical condition assessment of a unit. */
export type DeviceCondition = 'new' | 'good' | 'fair' | 'damaged';

/** Current lifecycle status of a physical device unit. */
export type PhysicalDeviceStatus = 'available' | 'reserved' | 'loaned' | 'maintenance' | 'retired';

/**
 * Domain entity representing a device model in the catalogue.
 * Stock counts are derived dynamically from physical units rather than stored here.
 */
export interface DeviceModel {
  id: string;
  modelId: string;
  name: string;
  brand: string;
  category: DeviceCategory;
  description: string;
  imageUrl?: string;
  specs: Record<string, string>;
  maxLoanDays: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  etag?: string;
}

/**
 * Domain entity representing a single physical unit belonging to a {@link DeviceModel}.
 */
export interface PhysicalDevice {
  id: string;
  modelId: string;
  serialNumber: string;
  assetTag: string;
  status: PhysicalDeviceStatus;
  condition: DeviceCondition;
  location: string;
  currentLoanId: string | null;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  etag?: string;
}

/**
 * Read DTO combining a device model with optional real-time unit counts calculated in the application layer.
 */
export interface DeviceCatalogueItem {
  id: string;
  modelId: string;
  model: string;
  brand: string;
  category: DeviceCategory;
  totalUnits?: number;
  availableUnits?: number;
}
