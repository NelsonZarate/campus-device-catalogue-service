import { describe, expect, it } from 'vitest';
import { demoInventory, insertMissing, isTestInventory } from './seed';
import { deviceCategories, type PhysicalDevice } from '../src/domain/device.model';
import { FakeDeviceRepo } from '../src/infra/fake-device-repo';
import { listDevices } from '../src/app/list-devices';

describe('Task 6.1 demo inventory', () => {
  it('covers all categories with distinct IDs, asset tags and serial numbers', () => {
    const { models, devices } = demoInventory();
    expect(new Set(models.map((m) => m.category))).toEqual(new Set(deviceCategories));
    expect(new Set(models.map((m) => m.modelId)).size).toBe(models.length);
    expect(models.every((m) => m.maxLoanDays === 2 && m.id === m.modelId)).toBe(true);
    for (const field of ['id', 'assetTag', 'serialNumber'] as const) {
      expect(new Set(devices.map((d) => d[field])).size).toBe(devices.length);
    }
    expect(devices.every((d) => models.some((m) => m.modelId === d.modelId))).toBe(true);
  });

  it('supports public browsing, concurrent booking of the last camera and a waitlist', async () => {
    const { models, devices } = demoInventory();
    const deps = { deviceRepo: new FakeDeviceRepo(models, devices) };
    const catalogue = await listDevices(deps, { isAuthenticated: false });
    expect(catalogue).toHaveLength(5);
    expect(catalogue.every((m) => !('availableUnits' in m) && !('totalUnits' in m))).toBe(true);
    const stock = await listDevices(deps, { isAuthenticated: true });
    expect(stock).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ modelId: 'mbp-14', availableUnits: 2, totalUnits: 3 }),
        expect.objectContaining({ modelId: 'eos-r6', availableUnits: 1, totalUnits: 1 }),
        expect.objectContaining({ modelId: 'h4n-pro', availableUnits: 0, totalUnits: 1 }),
      ])
    );
  });

  it('keeps existing loans and repairs only the missing unit after an interrupted run', async () => {
    const db = new Map<string, PhysicalDevice>();
    const create = async (unit: PhysicalDevice) => {
      if (db.has(unit.id)) throw { code: 409 };
      db.set(unit.id, unit);
    };
    const exists = async (unit: PhysicalDevice) => db.get(unit.id)?.modelId === unit.modelId;
    const { devices } = demoInventory('2026-12-12T10:00:00Z');
    await insertMissing(devices.slice(0, -1), create, exists);
    db.get('mbp-14-01').status = 'reserved';
    db.get('mbp-14-01').currentLoanId = 'loan-one';
    db.get('mbp-14-02').status = 'loaned';
    db.get('mbp-14-02').currentLoanId = 'loan-two';
    const original = structuredClone([...db.values()]);
    const next = demoInventory('2026-12-13T10:00:00Z');
    expect(await insertMissing(next.devices, create, exists)).toEqual({ created: 1, preserved: 8 });
    expect(await insertMissing(next.devices, create, exists)).toEqual({ created: 0, preserved: 9 });
    expect([...db.values()].slice(0, -1)).toEqual(original);
  });

  it.each([409, 403, 500])('propagates unexpected Cosmos errors (%i)', async (code) => {
    const error = { code };
    await expect(
      insertMissing(
        demoInventory().models,
        async () => {
          throw error;
        },
        async () => false
      )
    ).rejects.toBe(error);
  });

  it('refuses other databases and non-Test endpoints', () => {
    const endpoint = 'https://cosmos-campus-loan-test-example.documents.azure.com:443/';
    expect(isTestInventory(endpoint, 'DeviceInventoryDB')).toBe(true);
    expect(isTestInventory(endpoint, 'LoanDB')).toBe(false);
    expect(isTestInventory(endpoint.replace('-test-', '-prod-'), 'DeviceInventoryDB')).toBe(false);
  });
});
