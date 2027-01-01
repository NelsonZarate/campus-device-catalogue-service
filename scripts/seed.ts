import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { CosmosClient, type Container } from '@azure/cosmos';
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

const database = 'DeviceInventoryDB';
type Settings = Record<string, string | undefined>;

/** Resolve the Terraform suffix before looking up credentials or publishing code. */
export function seedTarget(target: string, env: Settings) {
  if (
    env.GITHUB_ACTIONS === 'true' &&
    (env.GITHUB_REF !== 'refs/heads/main' ||
      env.GITHUB_JOB !== target ||
      !['push', 'workflow_dispatch'].includes(env.GITHUB_EVENT_NAME) ||
      (target !== 'test' && env.GITHUB_EVENT_NAME !== 'workflow_dispatch'))
  ) {
    throw new Error('Invalid workflow context');
  }
  if (target === 'local' && env.GITHUB_ACTIONS !== 'true') {
    return { target, host: 'localhost:8081', app: '', group: '' };
  }
  if (
    !['test', 'staging', 'production'].includes(target) ||
    (target !== 'test' && env.GITHUB_ACTIONS !== 'true')
  ) {
    throw new Error('Use local, test or an approved promotion');
  }
  const stage = target === 'production' ? 'prod' : target;
  const app = env.AZURE_FUNCTIONAPP_NAME || '';
  const suffix = new RegExp('^func-cat-' + stage + '-(g[0-9]+)$').exec(app)?.[1];
  if (!suffix) throw new Error('Wrong Catalogue Function App');
  return {
    target,
    app,
    group: 'rg-campus-loan-' + stage,
    host: 'cosmos-campus-loan-' + stage + '-' + suffix + '.documents.azure.com',
  };
}

/** Never use a cloud key with an arbitrary URL or a different database. */
export function inventoryConfig(destination: ReturnType<typeof seedTarget>, settings: Settings) {
  const {
    COSMOS_ENDPOINT: endpoint,
    COSMOS_KEY: key,
    COSMOS_DATABASE_NAME: name,
    COSMOS_DATABASE_ID: id,
  } = settings;
  const origin = 'https://' + destination.host;
  const valid = [origin, origin + '/'];
  if (destination.app) valid.push(origin + ':443', origin + ':443/');
  if (
    !valid.includes(endpoint) ||
    !key?.trim() ||
    (name || id) !== database ||
    (id && id !== database)
  )
    throw new Error('Invalid inventory settings');
  return { endpoint, key };
}

function readSettings(destination: ReturnType<typeof seedTarget>): Settings {
  if (!destination.app) {
    const local = existsSync('local.settings.json')
      ? JSON.parse(readFileSync('local.settings.json', 'utf8')).Values
      : {};
    return { ...local, ...process.env };
  }
  // Capture only the three required values in memory. Never print CLI output.
  const data = execFileSync(
    'az',
    [
      'functionapp',
      'config',
      'appsettings',
      'list',
      '--name',
      destination.app,
      '--resource-group',
      destination.group,
      '--only-show-errors',
      '--query',
      "[?name=='COSMOS_ENDPOINT' || name=='COSMOS_DATABASE_NAME' || name=='COSMOS_KEY'].{name:name,value:value}",
      '-o',
      'json',
    ],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
  );
  return Object.fromEntries(JSON.parse(data).map(({ name, value }) => [name, value]));
}

async function seedContainer<T extends RecordId>(
  container: Container,
  records: T[],
  checkOnly: boolean
) {
  const { resource: definition } = await container.read();
  const paths = definition?.partitionKey?.paths;
  if (paths?.length !== 1 || paths[0] !== '/modelId') throw new Error('Unexpected partition key');
  const exists = async (record: T) => {
    const { resource } = await container.item(record.id, record.modelId).read<T>();
    return resource?.id === record.id && resource.modelId === record.modelId;
  };
  if (checkOnly) {
    let present = 0;
    for (const record of records) if (await exists(record)) present++;
    return { present, missing: records.length - present };
  }
  return insertMissing(records, (record) => container.items.create(record), exists);
}

async function main(args: string[]) {
  const [target, flag] = args;
  if (args.length !== 1 && !(args.length === 2 && flag === '--check'))
    throw new Error('Invalid arguments');
  const destination = seedTarget(target, process.env);
  const client = new CosmosClient(inventoryConfig(destination, readSettings(destination)));
  try {
    const db = client.database(database);
    const { models, devices } = demoInventory();
    const checkOnly = flag === '--check';
    const modelStats = await seedContainer(db.container('DeviceModels'), models, checkOnly);
    const unitStats = await seedContainer(db.container('PhysicalDevices'), devices, checkOnly);
    console.log(
      JSON.stringify({
        target,
        database,
        checkOnly,
        DeviceModels: modelStats,
        PhysicalDevices: unitStats,
      })
    );
  } finally {
    client.dispose();
  }
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(
      'Seed failed. Check target, Azure access and inventory configuration. Status:',
      Number.isInteger(error?.code) ? error.code : 'unknown'
    );
    process.exitCode = 1;
  });
}
