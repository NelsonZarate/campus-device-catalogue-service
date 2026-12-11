import { DeviceRepo } from '../domain/device-repo';
import { DeviceModel, PhysicalDevice } from '../domain/device.model';

/**
 * Infrastructure Adapter: In-memory fake implementation of DeviceRepo for testing.
 * Provides deterministic data without external dependencies.
 */
export class FakeDeviceRepo implements DeviceRepo {
  constructor(
    private readonly models: DeviceModel[] = [],
    private readonly devices: PhysicalDevice[] = []
  ) {}

  async listModels(): Promise<DeviceModel[]> {
    return [...this.models];
  }

  async listPhysicalDevices(): Promise<PhysicalDevice[]> {
    return [...this.devices];
  }
}
