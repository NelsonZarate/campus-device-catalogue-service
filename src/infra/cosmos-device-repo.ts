import { Container } from '@azure/cosmos';
import { DeviceRepo } from '../domain/device-repo';
import { DeviceModel, PhysicalDevice } from '../models/device.model';

/**
 * Infrastructure Adapter: Cosmos DB implementation of the DeviceRepo port.
 * Uses the Cosmos DB singleton for connection management.
 */
export class CosmosDeviceRepo implements DeviceRepo {
  constructor(
    private readonly modelsContainer: Container,
    private readonly devicesContainer: Container
  ) {}

  async listModels(): Promise<DeviceModel[]> {
    const { resources } = await this.modelsContainer.items
      .query<DeviceModel>('SELECT * FROM c')
      .fetchAll();
    return resources;
  }

  async listPhysicalDevices(): Promise<PhysicalDevice[]> {
    const { resources } = await this.devicesContainer.items
      .query<PhysicalDevice>('SELECT * FROM c')
      .fetchAll();
    return resources;
  }
}
