import type { Container, ItemDefinition } from '@azure/cosmos';
import type { IDeviceRepository } from '../domain/device-repo';
import type { DeviceModel, PhysicalDevice } from '../domain/device.model';
import { ConcurrencyConflictError } from '../domain/errors';

interface CosmosErrorLike {
  code?: number | string;
  statusCode?: number;
}

type CosmosDocument<T> = T &
  ItemDefinition & {
    _etag?: string;
    _rid?: string;
    _self?: string;
    _attachments?: string;
    _ts?: number;
  };

/**
 * Azure Cosmos DB adapter for {@link IDeviceRepository}.
 * Uses `/modelId` as the partition key, prefers Point Reads and `readAll`,
 * uses parameterized queries for status filtering, and maps `_etag` to `etag`.
 */
export class CosmosDeviceRepo implements IDeviceRepository {
  public constructor(
    private readonly modelsContainer: Container,
    private readonly devicesContainer: Container
  ) {}

  public async listModels(): Promise<DeviceModel[]> {
    const { resources } = await this.modelsContainer.items
      .readAll<CosmosDocument<DeviceModel>>()
      .fetchAll();

    return resources.map((doc) => this.toDomainEntity<DeviceModel>(doc));
  }

  public async findModelById(modelId: string): Promise<DeviceModel | null> {
    const { resources } = await this.modelsContainer.items
      .readAll<CosmosDocument<DeviceModel>>({ partitionKey: modelId })
      .fetchAll();

    return resources[0] ? this.toDomainEntity<DeviceModel>(resources[0]) : null;
  }

  public async saveModel(model: DeviceModel): Promise<DeviceModel> {
    const payload = this.toPersistencePayload(model);
    const { resource } = await this.modelsContainer.items.upsert<CosmosDocument<DeviceModel>>(
      payload
    );

    if (!resource) {
      throw new Error(`Failed to persist device model '${model.modelId}'.`);
    }

    return this.toDomainEntity<DeviceModel>(resource);
  }

  public async listPhysicalDevices(): Promise<PhysicalDevice[]> {
    const { resources } = await this.devicesContainer.items
      .readAll<CosmosDocument<PhysicalDevice>>()
      .fetchAll();

    return resources.map((doc) => this.toDomainEntity<PhysicalDevice>(doc));
  }

  public async findPhysicalDevicesByModelId(modelId: string): Promise<PhysicalDevice[]> {
    const { resources } = await this.devicesContainer.items
      .readAll<CosmosDocument<PhysicalDevice>>({ partitionKey: modelId })
      .fetchAll();

    return resources.map((doc) => this.toDomainEntity<PhysicalDevice>(doc));
  }

  public async findAvailablePhysicalDevicesByModelId(modelId: string): Promise<PhysicalDevice[]> {
    const { resources } = await this.devicesContainer.items
      .query<CosmosDocument<PhysicalDevice>>(
        {
          query: 'SELECT * FROM c WHERE c.modelId = @modelId AND c.status = @status',
          parameters: [
            { name: '@modelId', value: modelId },
            { name: '@status', value: 'available' },
          ],
        },
        { partitionKey: modelId }
      )
      .fetchAll();

    return resources.map((doc) => this.toDomainEntity<PhysicalDevice>(doc));
  }

  public async findPhysicalDeviceById(
    deviceId: string,
    modelId: string
  ): Promise<PhysicalDevice | null> {
    try {
      const { resource } = await this.devicesContainer
        .item(deviceId, modelId)
        .read<CosmosDocument<PhysicalDevice>>();

      return resource ? this.toDomainEntity<PhysicalDevice>(resource) : null;
    } catch (error: unknown) {
      if (this.getStatusCode(error) === 404) {
        return null;
      }
      throw error;
    }
  }

  public async savePhysicalDevice(
    device: PhysicalDevice,
    expectedEtag?: string
  ): Promise<PhysicalDevice> {
    const payload = this.toPersistencePayload(device);

    try {
      const response = expectedEtag
        ? await this.devicesContainer
            .item(device.id, device.modelId)
            .replace<CosmosDocument<PhysicalDevice>>(payload, {
              accessCondition: { type: 'IfMatch', condition: expectedEtag },
            })
        : await this.devicesContainer.items.upsert<CosmosDocument<PhysicalDevice>>(payload);

      if (!response.resource) {
        throw new Error(`Failed to persist physical device '${device.id}'.`);
      }

      return this.toDomainEntity<PhysicalDevice>(response.resource);
    } catch (error: unknown) {
      if (this.getStatusCode(error) === 412) {
        throw new ConcurrencyConflictError(
          `Physical device '${device.id}' was modified concurrently.`
        );
      }
      throw error;
    }
  }

  public async countAvailableByModelId(modelId: string): Promise<number> {
    const { resources } = await this.devicesContainer.items
      .query<number>(
        {
          query: 'SELECT VALUE COUNT(1) FROM c WHERE c.modelId = @modelId AND c.status = @status',
          parameters: [
            { name: '@modelId', value: modelId },
            { name: '@status', value: 'available' },
          ],
        },
        { partitionKey: modelId }
      )
      .fetchAll();

    return resources[0] ?? 0;
  }

  private toDomainEntity<T extends { etag?: string }>(doc: CosmosDocument<T>): T {
    const copy: Record<string, unknown> = { ...doc };
    const etag = doc._etag;

    delete copy._etag;
    delete copy._rid;
    delete copy._self;
    delete copy._attachments;
    delete copy._ts;

    if (etag) {
      copy.etag = etag;
    }

    return copy as unknown as T;
  }

  private toPersistencePayload<T extends { etag?: string }>(entity: T): CosmosDocument<T> {
    const payload: Record<string, unknown> = { ...entity };
    delete payload.etag;
    return payload as unknown as CosmosDocument<T>;
  }

  private getStatusCode(error: unknown): number | undefined {
    if (typeof error !== 'object' || error === null) {
      return undefined;
    }
    const err = error as CosmosErrorLike;
    if (typeof err.code === 'number') {
      return err.code;
    }
    return err.statusCode;
  }
}