import { describe, expect, it } from 'vitest';
import { demoInventory, insertMissing, seedTarget, inventoryConfig } from './seed';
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

  it('creates five models and nine units once across two full runs', async () => {
    const { models, devices } = demoInventory();
    const records = new Map<string, string>();
    const create = async (item: { id: string; modelId: string }) => {
      if (records.has(item.id)) throw { code: 409 };
      records.set(item.id, item.modelId);
    };
    const exists = async (item: { id: string; modelId: string }) =>
      records.get(item.id) === item.modelId;
    for (const batch of [models, devices]) {
      expect(await insertMissing(batch, create, exists)).toEqual({
        created: batch.length,
        preserved: 0,
      });
      expect(await insertMissing(batch, create, exists)).toEqual({
        created: 0,
        preserved: batch.length,
      });
    }
    expect(records.size).toBe(14);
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
});

describe('Catalogue seed destinations', () => {
  const env = {
    GITHUB_ACTIONS: 'true',
    GITHUB_REF: 'refs/heads/main',
    GITHUB_EVENT_NAME: 'workflow_dispatch',
  };
  const settings = {
    COSMOS_KEY: 'fake',
    COSMOS_DATABASE_NAME: 'DeviceInventoryDB',
    COSMOS_ENDPOINT: 'https://cosmos-campus-loan-test-g6561495.documents.azure.com:443/',
  };
  const test = { AZURE_FUNCTIONAPP_NAME: 'func-cat-test-g6561495' };
  it.each([
    ['test', 'test'],
    ['staging', 'staging'],
    ['production', 'prod'],
  ])('binds %s to the matching Function and account', (target, stage) => {
    const d = seedTarget(target, {
      ...env,
      GITHUB_JOB: target,
      AZURE_FUNCTIONAPP_NAME: 'func-cat-' + stage + '-g6561495',
    });
    expect(d.group).toBe('rg-campus-loan-' + stage);
    const endpoint = settings.COSMOS_ENDPOINT.replace('-test-', '-' + stage + '-');
    expect(inventoryConfig(d, { ...settings, COSMOS_ENDPOINT: endpoint }).endpoint).toBe(endpoint);
  });
  it('accepts a main push only for Test', () => {
    expect(
      seedTarget('test', { ...env, ...test, GITHUB_JOB: 'test', GITHUB_EVENT_NAME: 'push' }).app
    ).toBe(test.AZURE_FUNCTIONAPP_NAME);
    expect(() =>
      seedTarget('production', {
        ...env,
        GITHUB_JOB: 'production',
        GITHUB_EVENT_NAME: 'push',
        AZURE_FUNCTIONAPP_NAME: 'func-cat-prod-g6561495',
      })
    ).toThrow();
  });
  it('isolates the emulator from Azure', () => {
    const d = seedTarget('local', {});
    expect(
      inventoryConfig(d, { ...settings, COSMOS_ENDPOINT: 'https://localhost:8081/' }).key
    ).toBe('fake');
    expect(() => inventoryConfig(d, settings)).toThrow();
  });
  it.each(['', 'prod', 'unknown', 'production', 'staging'])(
    'rejects unapproved local target %s',
    (target) => {
      expect(() =>
        seedTarget(target, { AZURE_FUNCTIONAPP_NAME: 'func-cat-prod-g6561495' })
      ).toThrow();
    }
  );
  it.each([
    { GITHUB_REF: 'refs/heads/feature' },
    { GITHUB_EVENT_NAME: 'pull_request' },
    { GITHUB_JOB: 'production' },
    { AZURE_FUNCTIONAPP_NAME: 'func-cat-prod-g6561495' },
  ])('rejects mismatched deployment %o', (override) => {
    expect(() =>
      seedTarget('test', { ...test, ...env, GITHUB_JOB: 'test', ...override })
    ).toThrow();
  });
  it.each([
    { COSMOS_DATABASE_NAME: 'LoanDB' },
    { COSMOS_DATABASE_ID: 'NotificationDB' },
    { COSMOS_KEY: '' },
    ...['-prod-', '-staging-', '-test-other-'].map((stage) => ({
      COSMOS_ENDPOINT: settings.COSMOS_ENDPOINT.replace('-test-', stage),
    })),
    { COSMOS_ENDPOINT: settings.COSMOS_ENDPOINT.replace('https', 'http') },
    { COSMOS_ENDPOINT: settings.COSMOS_ENDPOINT + 'path' },
  ])('rejects unsafe settings %o', (override) => {
    expect(() => inventoryConfig(seedTarget('test', test), { ...settings, ...override })).toThrow();
  });
});
