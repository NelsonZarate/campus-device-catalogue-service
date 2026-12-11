import { Container } from '@azure/cosmos';
import { DeviceRepo } from '../domain/device-repo';
import { DeviceModel, PhysicalDevice } from '../domain/device.model';

/**
 * Infrastructure Adapter: Cosmos DB implementation of the DeviceRepo port.
 * Handles mapping between storage format (_etag) and domain model (etag).
 */
export class CosmosDeviceRepo implements DeviceRepo {
  constructor(
    private readonly modelsContainer: Container,
    private readonly devicesContainer: Container
  ) {}

  async listModels(): Promise<DeviceModel[]> {
    const { resources } = await this.modelsContainer.items
      .query<DeviceModel & { _etag?: string }>('SELECT * FROM c')
      .fetchAll();

    return resources.map((r) => {
      const { _etag, ...rest } = r;
      return { ...rest, etag: _etag };
    });
  }

  async listPhysicalDevices(): Promise<PhysicalDevice[]> {
    const { resources } = await this.devicesContainer.items
      .query<PhysicalDevice & { _etag?: string }>('SELECT * FROM c')
      .fetchAll();

    return resources.map((r) => {
      const { _etag, ...rest } = r;
      return { ...rest, etag: _etag };
    });
  }
}