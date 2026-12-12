import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest';
import { HttpRequest, HttpResponse, InvocationContext } from '@azure/functions';
import { createLocalJWKSet, createRemoteJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { getDeviceRepo } from '../config/appServices';
import { FakeDeviceRepo } from '../infra/fake-device-repo';
import { listDevicesHttp } from './list-devices-http';

vi.mock('../config/appServices', () => ({ getDeviceRepo: vi.fn() }));
vi.mock('jose', { spy: true });

const repo = new FakeDeviceRepo([
  {
    id: '1',
    modelId: 'mbp-14',
    name: 'MacBook Pro 14',
    brand: 'Apple',
    category: 'laptop',
    description: '',
    specs: {},
    isActive: true,
    maxLoanDays: 2,
    createdAt: '',
    updatedAt: '',
  },
]);
const model = {
  id: '1',
  modelId: 'mbp-14',
  brand: 'Apple',
  model: 'MacBook Pro 14',
  category: 'laptop',
};
const context = new InvocationContext({ functionName: 'listDevices', logHandler: () => {} });
let validToken: string;
let expiredToken: string;
let wrongAudience: string;

beforeAll(async () => {
  vi.mocked(getDeviceRepo).mockReturnValue(repo);
  vi.stubEnv('AUTH0_DOMAIN', 'tenant.example.test');
  vi.stubEnv('AUTH0_AUDIENCE', 'catalogue');
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const localKeys = createLocalJWKSet({ keys: [await exportJWK(publicKey)] });
  vi.mocked(createRemoteJWKSet).mockReturnValue(localKeys as ReturnType<typeof createRemoteJWKSet>);
  const token = (aud: string, exp: string | number) =>
    new SignJWT({})
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer('https://tenant.example.test/')
      .setAudience(aud)
      .setSubject('student-1')
      .setExpirationTime(exp)
      .sign(privateKey);
  validToken = await token('catalogue', '5m');
  expiredToken = await token('catalogue', 1);
  wrongAudience = await token('another-api', '5m');
});
afterAll(() => vi.unstubAllEnvs());

async function get(query = '', token?: string) {
  const request = new HttpRequest({
    url: 'http://localhost:7071/api/devices' + query,
    method: 'GET',
    headers: { 'x-correlation-id': 'test-id', ...(token && { authorization: 'Bearer ' + token }) },
  });
  const response = new HttpResponse(await listDevicesHttp(request, context));
  expect(response.headers.get('x-correlation-id')).toBe('test-id');
  return { status: response.status, body: await response.json() };
}

describe('GET /api/devices', () => {
  it('lists only public fields', async () => {
    expect(await get()).toEqual({ status: 200, body: [model] });
  });

  it('combines both filters and distinguishes no stock from hidden stock', async () => {
    expect(await get('?category=Laptop&modelId=mbp-14', validToken)).toEqual({
      status: 200,
      body: [{ ...model, totalUnits: 0, availableUnits: 0 }],
    });
  });

  it('returns an empty list for a supported category without active models', async () => {
    expect(await get('?category=audio')).toEqual({ status: 200, body: [] });
  });

  it.each([
    '?category=bad',
    '?category=',
    '?modelId=%20',
    '?modelId=a&modelId=b',
    '?category=audio&category=tablet',
  ])('rejects invalid filters %s', async (query) => {
    expect((await get(query)).status).toBe(400);
  });

  it.each(['?modelId=missing', '?modelId=mbp-14&category=camera'])(
    'returns 404 for %s',
    async (query) => {
      expect((await get(query)).status).toBe(404);
    }
  );

  it('rejects malformed, expired or wrong-audience tokens', async () => {
    for (const token of ['invalid', expiredToken, wrongAudience]) {
      expect((await get('', token)).status).toBe(401);
    }
  });

  it('does not expose database errors', async () => {
    vi.spyOn(repo, 'listModels').mockRejectedValueOnce(new Error('private details'));
    expect(await get()).toEqual({ status: 500, body: { error: 'Internal server error' } });
  });
});
