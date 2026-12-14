import { createHash, timingSafeEqual } from 'node:crypto';
import type { HttpHandler } from '@azure/functions';
import { createLogger, getOrCreateCorrelationId } from '../utils/logger';

function digest(value: string) {
  return createHash('sha256').update(value, 'utf8').digest();
}

/** Wrap an internal Azure Functions handler before registering it with app.http. */
export function requireServiceKey(handler: HttpHandler): HttpHandler {
  return async (request, context) => {
    const expected = process.env.INTERNAL_SERVICE_KEY;
    const supplied = request.headers.get('x-service-key');
    const configured = expected?.trim() && expected.trim() !== 'change-in-ci-or-tfvars';

    // Both digests have the same size, even when the original strings differ in length.
    if (configured && supplied && timingSafeEqual(digest(supplied), digest(expected))) {
      return handler(request, context);
    }

    const correlationId = getOrCreateCorrelationId(request);
    const logger = createLogger(context, correlationId);
    if (!configured) {
      logger.error('Internal service authentication is not configured');
    } else {
      logger.warn('Internal service authentication rejected');
    }

    return {
      status: configured ? 401 : 503,
      headers: {
        'x-correlation-id': correlationId,
        'Cache-Control': 'no-store',
        ...(configured ? { 'WWW-Authenticate': 'ServiceKey' } : {}),
      },
      jsonBody: { error: configured ? 'Unauthorised' : 'Service unavailable' },
    };
  };
}
