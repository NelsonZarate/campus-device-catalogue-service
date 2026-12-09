import CosmosSingleton from './cosmos';
import { CosmosDeviceRepo } from '../infra/cosmos-device-repo';
import { DeviceRepo } from '../domain/device-repo';

/**
 * Dependency Resolver: Factory function for DeviceRepo implementation.
 * Uses the Cosmos DB singleton to obtain container references.
 * @returns DeviceRepo instance bound to Cosmos DB containers.
 */
export function getDeviceRepo(): DeviceRepo {
  return new CosmosDeviceRepo(
    CosmosSingleton.getDeviceModelsContainer(),
    CosmosSingleton.getPhysicalDevicesContainer()
  );
}
