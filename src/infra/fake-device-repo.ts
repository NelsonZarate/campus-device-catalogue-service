import type { IDeviceRepository } from '../domain/device-repo';
import type { DeviceModel, PhysicalDevice } from '../domain/device.model';
import { ConcurrencyConflictError } from '../domain/errors';

/**
 * In-memory fake implementation of {@link IDeviceRepository} for unit tests.
 * Simulates Cosmos DB ETag generation and optimistic concurrency checks.
 */
export class FakeDeviceRepo implements IDeviceRepository {
  private readonly models: DeviceModel[];
  private readonly devices: PhysicalDevice[];
  private etagCounter = 1;

  /**
   * Creates a new FakeDeviceRepo seeded with optional models and physical devices.
   *
   * @param initialModels - Initial device models to store in memory.
   * @param initialDevices - Initial physical devices to store in memory.
   */
  public constructor(initialModels: DeviceModel[] = [], initialDevices: PhysicalDevice[] = []) {
    this.models = initialModels.map((m) => ({ ...m }));
    this.devices = initialDevices.map((d) => ({ ...d, etag: d.etag ?? this.nextEtag() }));
  }

  /** {@inheritDoc IDeviceRepository.listModels} */
  public async listModels(): Promise<DeviceModel[]> {
    return this.models.map((m) => ({ ...m }));
  }

  /** {@inheritDoc IDeviceRepository.findModelById} */
  public async findModelById(modelId: string): Promise<DeviceModel | null> {
    const found = this.models.find((m) => m.modelId === modelId);
    return found ? { ...found } : null;
  }

  /** {@inheritDoc IDeviceRepository.saveModel} */
  public async saveModel(model: DeviceModel): Promise<DeviceModel> {
    const updated: DeviceModel = { ...model, etag: this.nextEtag() };
    const idx = this.models.findIndex((m) => m.modelId === model.modelId);
    if (idx >= 0) {
      this.models[idx] = updated;
    } else {
      this.models.push(updated);
    }
    return { ...updated };
  }

  /** {@inheritDoc IDeviceRepository.listPhysicalDevices} */
  public async listPhysicalDevices(): Promise<PhysicalDevice[]> {
    return this.devices.map((d) => ({ ...d }));
  }

  /** {@inheritDoc IDeviceRepository.findPhysicalDevicesByModelId} */
  public async findPhysicalDevicesByModelId(modelId: string): Promise<PhysicalDevice[]> {
    return this.devices.filter((d) => d.modelId === modelId).map((d) => ({ ...d }));
  }

  /** {@inheritDoc IDeviceRepository.findAvailablePhysicalDevicesByModelId} */
  public async findAvailablePhysicalDevicesByModelId(modelId: string): Promise<PhysicalDevice[]> {
    return this.devices
      .filter((d) => d.modelId === modelId && d.status === 'available')
      .map((d) => ({ ...d }));
  }

  /** {@inheritDoc IDeviceRepository.findPhysicalDeviceById} */
  public async findPhysicalDeviceById(
    deviceId: string,
    modelId: string
  ): Promise<PhysicalDevice | null> {
    const found = this.devices.find((d) => d.id === deviceId && d.modelId === modelId);
    return found ? { ...found } : null;
  }

  /** {@inheritDoc IDeviceRepository.savePhysicalDevice} */
  public async savePhysicalDevice(
    device: PhysicalDevice,
    expectedEtag?: string
  ): Promise<PhysicalDevice> {
    const idx = this.devices.findIndex((d) => d.id === device.id && d.modelId === device.modelId);

    if (expectedEtag !== undefined) {
      const current = idx >= 0 ? this.devices[idx] : undefined;
      if (!current || current.etag !== expectedEtag) {
        throw new ConcurrencyConflictError(
          `Physical device '${device.id}' was modified concurrently.`
        );
      }
    }

    const updated: PhysicalDevice = { ...device, etag: this.nextEtag() };
    if (idx >= 0) {
      this.devices[idx] = updated;
    } else {
      this.devices.push(updated);
    }
    return { ...updated };
  }

  /** {@inheritDoc IDeviceRepository.countAvailableByModelId} */
  public async countAvailableByModelId(modelId: string): Promise<number> {
    return this.devices.filter((d) => d.modelId === modelId && d.status === 'available').length;
  }

  private nextEtag(): string {
    return `"fake-etag-${this.etagCounter++}"`;
  }
}
