import { CosmosClient, Container, Database } from '@azure/cosmos';

/**
 * Dependency Resolver: Singleton management for Azure Cosmos DB client and containers.
 * Ensures only one CosmosClient instance is created and shared across the application.
 */
class CosmosSingleton {
  private static client: CosmosClient;

  /**
   * Retrieves or initializes the shared CosmosClient instance.
   * @returns Shared CosmosClient instance.
   */
  public static getClient(): CosmosClient {
    if (!this.client) {
      const endpoint = process.env.COSMOS_ENDPOINT || '';
      const key = process.env.COSMOS_KEY || '';
      this.client = new CosmosClient({ endpoint, key });
    }
    return this.client;
  }

  /**
   * Retrieves the Database instance using configuration from environment variables.
   * @returns Cosmos DB Database instance.
   */
  public static getDatabase(): Database {
    const dbName = process.env.COSMOS_DATABASE_ID || 'DeviceLoanDB';
    return this.getClient().database(dbName);
  }

  /**
   * Retrieves the container for device models.
   * @returns DeviceModels container instance.
   */
  public static getDeviceModelsContainer(): Container {
    return this.getDatabase().container('DeviceModels');
  }

  /**
   * Retrieves the container for physical device units.
   * @returns PhysicalDevices container instance.
   */
  public static getPhysicalDevicesContainer(): Container {
    return this.getDatabase().container('PhysicalDevices');
  }

  /**
   * Retrieves the container for loan reservations.
   * @returns LoanReservations container instance.
   */
  public static getLoanReservationsContainer(): Container {
    return this.getDatabase().container('LoanReservations');
  }

  /**
   * Retrieves the container for waitlist subscriptions.
   * @returns WaitlistSubscriptions container instance.
   */
  public static getWaitlistSubscriptionsContainer(): Container {
    return this.getDatabase().container('WaitlistSubscriptions');
  }
}

export default CosmosSingleton;
