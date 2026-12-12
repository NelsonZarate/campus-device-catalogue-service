import { existsSync, readFileSync } from 'node:fs';
import type { Container } from '@azure/cosmos';
import CosmosSingleton from '../src/config/cosmos';
import type { DeviceModel, PhysicalDevice } from '../src/domain/device.model';

const catalogue = [
  {
    modelId: 'mbp-14',
    brand: 'Apple',
    name: 'MacBook Pro 14',
    category: 'laptop',
    specs: { ram: '16 GB', storage: '512 GB' },
    units: ['available', 'available', 'maintenance'],
  },
  {
    modelId: 'ipad-air',
    brand: 'Apple',
    name: 'iPad Air',
    category: 'tablet',
    specs: { display: '11 inch' },
    units: ['available', 'available'],
  },
  {
    modelId: 'eos-r6',
    brand: 'Canon',
    name: 'EOS R6',
    category: 'camera',
    specs: { sensor: 'Full frame' },
    units: ['available'],
  },
  {
    modelId: 'h4n-pro',
    brand: 'Zoom',
    name: 'H4n Pro',
    category: 'audio',
    specs: { channels: '4' },
    units: ['maintenance'],
  },
  {
    modelId: 'usb-c-hub',
    brand: 'Anker',
    name: 'USB-C Hub',
    category: 'accessory',
    specs: { ports: '7' },
    units: ['available', 'available'],
  },
] as const;

/** Build stable identities independently of the order of the models in the catalogue. */
export function demoInventory(now = new Date().toISOString()) {
  const models: DeviceModel[] = [];
  const devices: PhysicalDevice[] = [];
  for (const { units, ...model } of catalogue) {
    const { modelId } = model;
    models.push({
      ...model,
      id: modelId,
      description: model.brand + ' ' + model.name,
      maxLoanDays: 2,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    units.forEach((status, index) => {
      const id = modelId + '-' + String(index + 1).padStart(2, '0');
      devices.push({
        id,
        modelId,
        status,
        serialNumber: 'DEMO-' + id.toUpperCase(),
        assetTag: 'TU-' + id.toUpperCase(),
        condition: 'good',
        location: status === 'maintenance' ? 'IT Workshop' : 'Library Desk',
        currentLoanId: null,
        createdAt: now,
        updatedAt: now,
      });
    });
  }
  return { models, devices };
}

type RecordId = { id: string; modelId: string };

/** Create missing records without replacing existing stock, timestamps or loan references. */
export async function insertMissing<T extends RecordId>(
  records: T[],
  create: (record: T) => Promise<unknown>,
  exists: (record: T) => Promise<boolean>
) {
  let created = 0;
  for (const record of records) {
    try {
      await create(record);
      created++;
    } catch (error) {
      // A conflict is safe only when this exact ID exists in this model's partition.
      if (Number(error?.code ?? error?.statusCode) !== 409 || !(await exists(record))) throw error;
    }
  }
  return { created, preserved: records.length - created };
}

function seedContainer<T extends RecordId>(container: Container, records: T[]) {
  return insertMissing(
    records,
    (record) => container.items.create(record),
    async (record) => {
      const { resource } = await container.item(record.id, record.modelId).read<T>();
      return resource?.id === record.id && resource.modelId === record.modelId;
    }
  );
}

/** Limit this demo to the Terraform Test account and the catalogue database. */
export function isTestInventory(endpoint: string, database: string): boolean {
  const url = new URL(endpoint);
  return (
    database === 'DeviceInventoryDB' &&
    url.protocol === 'https:' &&
    /^cosmos-campus-loan-test-[a-z0-9-]+\.documents\.azure\.com$/.test(url.hostname)
  );
}

async function main() {
  const settings = existsSync('local.settings.json')
    ? JSON.parse(readFileSync('local.settings.json', 'utf8')).Values
    : {};
  const endpoint = process.env.COSMOS_ENDPOINT || settings.COSMOS_ENDPOINT;
  const key = process.env.COSMOS_KEY || settings.COSMOS_KEY;
  const database =
    process.env.COSMOS_DATABASE_NAME ||
    process.env.COSMOS_DATABASE_ID ||
    settings.COSMOS_DATABASE_NAME ||
    settings.COSMOS_DATABASE_ID ||
    'DeviceInventoryDB';
  if (!endpoint || !key || !isTestInventory(endpoint, database)) {
    throw new Error('Invalid Test configuration');
  }
  Object.assign(process.env, {
    COSMOS_ENDPOINT: endpoint,
    COSMOS_KEY: key,
    COSMOS_DATABASE_NAME: database,
  });

  const client = CosmosSingleton.getClient();
  try {
    const { models, devices } = demoInventory();
    const modelStats = await seedContainer(CosmosSingleton.getDeviceModelsContainer(), models);
    const unitStats = await seedContainer(CosmosSingleton.getPhysicalDevicesContainer(), devices);
    console.log(JSON.stringify({ database, DeviceModels: modelStats, PhysicalDevices: unitStats }));
  } finally {
    client.dispose();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(
      'Seed failed. Check Test settings and Cosmos DB access. Status:',
      error?.code ?? 'unknown'
    );
    process.exitCode = 1;
  });
}
