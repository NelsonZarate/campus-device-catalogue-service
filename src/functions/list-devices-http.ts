import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { listDevices } from '../app/list-devices';
import { getDeviceRepo } from '../config/appServices';
import { createLogger, getOrCreateCorrelationId } from '../utils/logger';

function isRequestAuthenticated(request: HttpRequest): boolean {
  const authHeader = request.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ') && authHeader.slice(7).trim().length > 0) {
    return true;
  }
  const clientPrincipal = request.headers.get('x-ms-client-principal');
  return Boolean(clientPrincipal && clientPrincipal.trim().length > 0);
}

/**
 * Presentation HTTP Trigger: Lists available devices from the catalog.
 * Supports public access (basic info) and authenticated access (with availability).
 * Uses Cosmos DB singleton via DeviceRepo for data access.
 * Propagates x-correlation-id for request tracing.
 *
 * @param request - Incoming HTTP request.
 * @param context - Azure Functions invocation context.
 * @returns HTTP response with device list or 500 error.
 */
export async function listDevicesHttp(
  request: HttpRequest,
  context: InvocationContext
): Promise<HttpResponseInit> {
  const correlationId = getOrCreateCorrelationId(request);
  const logger = createLogger(context, correlationId);
  const isAuthenticated = isRequestAuthenticated(request);

  logger.info('Listing devices requested', { isAuthenticated });

  try {
    const deviceRepo = getDeviceRepo();
    const devices = await listDevices({ deviceRepo }, { isAuthenticated });

    logger.info('Devices listed successfully', {
      count: devices.length,
      isAuthenticated
    });

    return {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'x-correlation-id': correlationId
      },
      body: JSON.stringify(devices)
    };
  } catch (err) {
    logger.error('Failed to list devices', {
      error: err instanceof Error ? err.message : String(err)
    });

    return {
      status: 500,
      headers: {
        'Content-Type': 'application/json',
        'x-correlation-id': correlationId
      },
      body: JSON.stringify({ error: 'Internal server error' })
    };
  }
}

app.http('listDevices', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'devices',
  handler: listDevicesHttp
});