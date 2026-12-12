import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { listDevices } from '../app/list-devices';
import { getDeviceRepo } from '../config/appServices';
import { deviceCategories } from '../domain/device.model';
import { catalogueAccess } from '../infra/catalogue-auth';
import { createLogger, getOrCreateCorrelationId } from '../utils/logger';

/** GET /api/devices returns active models, optionally filtered by category and/or modelId. */
export async function listDevicesHttp(
  request: HttpRequest,
  context: InvocationContext
): Promise<HttpResponseInit> {
  const correlationId = getOrCreateCorrelationId(request);
  const logger = createLogger(context, correlationId);
  const reply = (status: number, jsonBody: unknown): HttpResponseInit => ({
    status,
    jsonBody,
    headers: {
      'x-correlation-id': correlationId,
      'Cache-Control': 'private, no-store',
      ...(status === 401 ? { 'WWW-Authenticate': 'Bearer' } : {}),
    },
  });

  const categories = request.query.getAll('category');
  const ids = request.query.getAll('modelId');
  const category = categories[0]?.trim().toLowerCase();
  const modelId = ids[0]?.trim();
  if (
    categories.length > 1 ||
    (categories.length && !deviceCategories.some((c) => c === category))
  ) {
    return reply(400, { error: 'Provide one category from: ' + deviceCategories.join(', ') });
  }
  if (ids.length > 1 || (ids.length && !modelId)) {
    return reply(400, { error: 'Provide one non-empty modelId' });
  }

  let access;
  try {
    access = await catalogueAccess(request.headers.get('authorization'));
  } catch {
    logger.error('Cannot verify catalogue access');
    return reply(503, { error: 'Authentication unavailable' });
  }
  if (access === 'invalid') return reply(401, { error: 'Invalid access token' });

  try {
    const devices = await listDevices(
      { deviceRepo: getDeviceRepo() },
      { isAuthenticated: access === 'verified', category, modelId }
    );
    if (modelId && !devices.length) return reply(404, { error: 'Device model not found' });
    logger.info('Devices listed', { count: devices.length, access });
    return reply(200, devices);
  } catch {
    logger.error('Failed to list devices');
    return reply(500, { error: 'Internal server error' });
  }
}

app.http('listDevices', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'devices',
  handler: listDevicesHttp,
});
