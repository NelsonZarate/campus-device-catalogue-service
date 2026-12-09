import { describe, expect, it } from 'vitest';
import { listDevices } from './list-devices';
import { FakeDeviceRepo } from '../infra/fake-device-repo';
import { DeviceModel, PhysicalDevice } from '../models/device.model';

const now = '2026-12-09T12:00:00Z';

const sampleModels: DeviceModel[] = [
  {
    id: '1',
    modelId: 'mbp-14',
    name: 'MacBook Pro 14',
    brand: 'Apple',
    category: 'laptop',
    description: 'M3 Pro laptop',
    specs: { ram: '18GB' },
    maxLoanDays: 7,
    totalUnits: 3,
    availableUnits: 2,
    isActive: true,
    createdAt: now,
    updatedAt: now
  },
  {
    id: '2',
    modelId: 'eos-r6',
    name: 'EOS R6',
    brand: 'Canon',
    category: 'camera',
    description: 'Full-frame camera',
    specs: { sensor: '20MP' },
    maxLoanDays: 3,
    totalUnits: 2,
    availableUnits: 0,
    isActive: true,
    createdAt: now,
    updatedAt: now
  },
  {
    id: '3',
    modelId: 'old-ipad',
    name: 'iPad Air 2',
    brand: 'Apple',
    category: 'tablet',
    description: 'Retired model',
    specs: {},
    maxLoanDays: 5,
    totalUnits: 1,
    availableUnits: 1,
    isActive: false,
    createdAt: now,
    updatedAt: now
  }
];

const sampleDevices: PhysicalDevice[] = [
  {
    id: 'dev-1',
    modelId: 'mbp-14',
    serialNumber: 'SN001',
    assetTag: 'CAMPUS-001',
    status: 'available',
    condition: 'new',
    location: 'Library Desk',
    createdAt: now,
    updatedAt: now
  },
  {
    id: 'dev-2',
    modelId: 'mbp-14',
    serialNumber: 'SN002',
    assetTag: 'CAMPUS-002',
    status: 'available',
    condition: 'good',
    location: 'Library Desk',
    createdAt: now,
    updatedAt: now
  },
  {
    id: 'dev-3',
    modelId: 'mbp-14',
    serialNumber: 'SN003',
    assetTag: 'CAMPUS-003',
    status: 'loaned',
    condition: 'good',
    location: 'Library Desk',
    createdAt: now,
    updatedAt: now
  },
  {
    id: 'dev-4',
    modelId: 'eos-r6',
    serialNumber: 'SN004',
    assetTag: 'CAMPUS-004',
    status: 'reserved',
    condition: 'good',
    location: 'Media Lab',
    createdAt: now,
    updatedAt: now
  },
  {
    id: 'dev-5',
    modelId: 'eos-r6',
    serialNumber: 'SN005',
    assetTag: 'CAMPUS-005',
    status: 'maintenance',
    condition: 'fair',
    location: 'IT Workshop',
    createdAt: now,
    updatedAt: now
  }
];

describe('listDevices use case', () => {
  it('returns active models without availableUnits for unauthenticated requests', async () => {
    const repo = new FakeDeviceRepo(sampleModels, sampleDevices);

    const result = await listDevices({ deviceRepo: repo }, { isAuthenticated: false });

    expect(result).toEqual([
      { id: '1', modelId: 'mbp-14', brand: 'Apple', model: 'MacBook Pro 14', category: 'laptop' },
      { id: '2', modelId: 'eos-r6', brand: 'Canon', model: 'EOS R6', category: 'camera' }
    ]);
    expect(result[0]).not.toHaveProperty('availableUnits');
  });

  it('aggregates available physical devices (status === available) per model for authenticated users', async () => {
    const repo = new FakeDeviceRepo(sampleModels, sampleDevices);

    const result = await listDevices({ deviceRepo: repo }, { isAuthenticated: true });

    expect(result).toEqual([
      {
        id: '1',
        modelId: 'mbp-14',
        brand: 'Apple',
        model: 'MacBook Pro 14',
        category: 'laptop',
        availableUnits: 2
      },
      {
        id: '2',
        modelId: 'eos-r6',
        brand: 'Canon',
        model: 'EOS R6',
        category: 'camera',
        availableUnits: 0
      }
    ]);
  });

  it('returns an empty list when no active models exist', async () => {
    const repo = new FakeDeviceRepo([], []);

    const result = await listDevices({ deviceRepo: repo }, { isAuthenticated: true });

    expect(result).toEqual([]);
  });
});