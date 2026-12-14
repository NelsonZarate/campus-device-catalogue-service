import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { allocateUnit, InventoryNotFoundError, releaseUnit } from '../app/unit-allocation';
import { getDeviceRepo } from '../config/appServices';
import { ConcurrencyConflictError } from '../domain/errors';
import { requireServiceKey } from '../middleware/require-service-key';
import { createLogger, getOrCreateCorrelationId } from '../utils/logger';

function validId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.trim() === value;
}

async function changeUnit(
  request: HttpRequest,
  context: InvocationContext
): Promise<HttpResponseInit> {
  const correlationId = getOrCreateCorrelationId(request);
  const logger = createLogger(context, correlationId);
  const reply = (status: number, jsonBody: unknown): HttpResponseInit => ({
    status,
    jsonBody,
    headers: { 'x-correlation-id': correlationId, 'Cache-Control': 'no-store' },
  });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return reply(400, { error: 'Expected a JSON object' });
  }
  const input = body as Record<string, unknown>;
  const byModel = request.method === 'POST';
  const modelId = byModel ? request.params.modelId : input.modelId;
  const deviceId = request.params.id;
  const action = byModel ? 'allocate' : input.action;
  const loanId = input.loanId;
  if (
    !validId(modelId) ||
    !validId(loanId) ||
    (!byModel && !validId(deviceId)) ||
    (action !== 'allocate' && action !== 'release') ||
    (byModel && Object.keys(input).some((k) => k !== 'loanId'))
  ) {
    return reply(400, { error: 'Invalid unit request' });
  }
  try {
    const repo = getDeviceRepo();
    const command = { modelId, deviceId, loanId };
    const unit =
      action === 'allocate' ? await allocateUnit(repo, command) : await releaseUnit(repo, command);
    logger.info('Unit updated', { action, modelId, deviceId: unit.id });
    return reply(200, {
      deviceId: unit.id,
      modelId,
      assetTag: unit.assetTag,
      status: unit.status,
      currentLoanId: unit.currentLoanId,
      etag: unit.etag,
    });
  } catch (error) {
    if (error instanceof InventoryNotFoundError)
      return reply(404, { error: 'Inventory not found' });
    if (error instanceof ConcurrencyConflictError)
      return reply(409, { error: 'Unit unavailable or changed' });
    logger.error('Unit update failed', { action, modelId });
    return reply(500, { error: 'Internal server error' });
  }
}

/** Internal inventory operations. Service authentication runs before parsing or database access. */
export const internalUnitsHttp = requireServiceKey(changeUnit);

app.http('changeUnit', {
  methods: ['PATCH'],
  authLevel: 'anonymous',
  route: 'internal/units/{id}',
  handler: internalUnitsHttp,
});
app.http('allocateByModel', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'internal/models/{modelId}/allocate',
  handler: internalUnitsHttp,
});
