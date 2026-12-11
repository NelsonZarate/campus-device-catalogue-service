import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import CosmosSingleton from '../config/cosmos';
import { createLogger, getOrCreateCorrelationId } from '../utils/logger';

/**
 * Presentation HTTP Trigger: Health check endpoint for service monitoring.
 * Checks Cosmos DB connectivity and returns service status with correlation ID propagation.
 * Public endpoint (authLevel: anonymous).
 *
 * @param request - Incoming HTTP request.
 * @param context - Azure Functions invocation context.
 * @returns HTTP response with health status, correlation ID, and database connectivity.
 */
export async function healthCheck(
  request: HttpRequest,
  context: InvocationContext
): Promise<HttpResponseInit> {
  const correlationId = getOrCreateCorrelationId(request);
  const logger = createLogger(context, correlationId);

  logger.info('Health check requested', {
    method: request.method,
    url: request.url
  });

  let databaseStatus = 'disconnected';

  try {
    await CosmosSingleton.getDatabase().read();
    databaseStatus = 'connected';
  } catch (err) {
    logger.error('Failed to connect to Cosmos DB', {
      error: err instanceof Error ? err.message : String(err)
    });
  }

  const isHealthy = databaseStatus === 'connected';

  logger.info('Health check completed', {
    status: isHealthy ? 'healthy' : 'degraded',
    databaseStatus
  });

  return {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'x-correlation-id': correlationId
    },
    body: JSON.stringify({
      status: isHealthy ? 'healthy' : 'degraded',
      service: 'campus-device-catalogue-service',
      timestamp: new Date().toISOString(),
      correlationId,
      database: {
        name:
          process.env.COSMOS_DATABASE_NAME ||
          process.env.COSMOS_DATABASE_ID ||
          'DeviceInventoryDB',
        status: databaseStatus
      }
    })
  };
}

app.http('health', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'health',
  handler: healthCheck
});
