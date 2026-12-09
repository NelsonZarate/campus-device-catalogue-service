export type DeviceCategory = 'laptop' | 'tablet' | 'camera' | 'audio' | 'accessory';

export type PhysicalDeviceStatus =
  | 'available'
  | 'reserved'
  | 'loaned'
  | 'maintenance'
  | 'retired';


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
  totalUnits: number;
  availableUnits: number;
  isActive: boolean;         
  createdAt: string;         
  updatedAt: string;         
  _etag?: string;
}

export interface PhysicalDevice {
  id: string;
  modelId: string;
  serialNumber: string;
  assetTag: string;
  status: PhysicalDeviceStatus;
  condition: 'new' | 'good' | 'fair' | 'damaged';
  location: string;
  currentLoanId?: string | null; 
  notes?: string;
  createdAt: string;         
  updatedAt: string;         
  _etag?: string;             
}