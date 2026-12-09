import { CosmosClient, Container, Database } from '@azure/cosmos';

class CosmosSingleton {
  private static client: CosmosClient;

  public static getClient(): CosmosClient {
    if (!this.client) {
      const endpoint = process.env.COSMOS_ENDPOINT || '';
      const key = process.env.COSMOS_KEY || '';
      this.client = new CosmosClient({ endpoint, key });
    }
    return this.client;
  }

  public static getDatabase(): Database {
    const dbName = process.env.COSMOS_DATABASE_ID || 'DeviceLoanDB';
    return this.getClient().database(dbName);
  }

  public static getDeviceModelsContainer(): Container {
    return this.getDatabase().container('DeviceModels');
  }

  public static getPhysicalDevicesContainer(): Container {
    return this.getDatabase().container('PhysicalDevices');
  }

  public static getLoanReservationsContainer(): Container {
    return this.getDatabase().container('LoanReservations');
  }

  public static getWaitlistSubscriptionsContainer(): Container {
    return this.getDatabase().container('WaitlistSubscriptions');
  }
}

export default CosmosSingleton;
