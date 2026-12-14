import { HttpRequest, InvocationContext } from '@azure/functions';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { requireServiceKey } from './require-service-key';

const testKey = 'catalogue-test-only';

function invoke(key?: string) {
  const request = new HttpRequest({
    method: 'PATCH',
    url: 'http://localhost:7071/api/internal/units/demo',
    headers: {
      'x-correlation-id': 'test-request',
      ...(key !== undefined ? { 'x-service-key': key } : {}),
    },
  });
  const logHandler = vi.fn();
  const context = new InvocationContext({ functionName: 'testInternal', logHandler });
  const handler = vi.fn(async () => ({ status: 204 }));
  const result = requireServiceKey(handler)(request, context);
  return { request, context, handler, logHandler, result };
}

describe('requireServiceKey', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('passes the original request and context to the handler exactly once', async () => {
    vi.stubEnv('INTERNAL_SERVICE_KEY', testKey);
    const { request, context, handler, result } = invoke(testKey);
    expect(await result).toEqual({ status: 204 });
    expect(handler).toHaveBeenCalledExactlyOnceWith(request, context);
  });

  it.each([undefined, '', 'other-key', 'catalogue-test-onlX'])(
    'rejects missing or incorrect credentials (case %#)',
    async (key) => {
      vi.stubEnv('INTERNAL_SERVICE_KEY', testKey);
      const { handler, logHandler, result } = invoke(key);
      const response = await result;
      expect(response).toMatchObject({
        status: 401,
        headers: { 'x-correlation-id': 'test-request' },
        jsonBody: { error: 'Unauthorised' },
      });
      expect(handler).not.toHaveBeenCalled();
      const output = JSON.stringify([response, logHandler.mock.calls]);
      expect(output).not.toContain(testKey);
      if (key) expect(output).not.toContain(key);
    }
  );

  it.each([undefined, '', '   ', 'change-in-ci-or-tfvars'])(
    'blocks calls when the service is not configured (case %#)',
    async (value) => {
      vi.stubEnv('INTERNAL_SERVICE_KEY', value);
      const { handler, result } = invoke(value);
      expect(await result).toMatchObject({ status: 503 });
      expect(handler).not.toHaveBeenCalled();
    }
  );
});
