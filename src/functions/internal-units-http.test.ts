import { HttpRequest, HttpResponse, InvocationContext } from '@azure/functions';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { demoInventory } from '../../scripts/seed';
import { getDeviceRepo } from '../config/appServices';
import { FakeDeviceRepo } from '../infra/fake-device-repo';
import { internalUnitsHttp } from './internal-units-http';

vi.mock('../config/appServices', () => ({ getDeviceRepo: vi.fn() }));
const context = new InvocationContext({ functionName: 'changeUnit', logHandler: () => {} });
const command = { modelId: 'eos-r6', loanId: 'loan-a', action: 'allocate' };
let repo: FakeDeviceRepo;

beforeEach(() => {
  vi.stubEnv('INTERNAL_SERVICE_KEY', 'test-only');
  const { models, devices } = demoInventory();
  repo = new FakeDeviceRepo(models, devices);
  vi.mocked(getDeviceRepo).mockReset().mockReturnValue(repo);
});
afterEach(() => vi.unstubAllEnvs());

async function send(body: unknown, key = 'test-only', byModel = false) {
  const request = new HttpRequest({
    method: byModel ? 'POST' : 'PATCH',
    url:
      'http://localhost:7071/api/internal/' +
      (byModel ? 'models/eos-r6/allocate' : 'units/eos-r6-01'),
    params: byModel ? { modelId: 'eos-r6' } : { id: 'eos-r6-01' },
    headers: { 'x-service-key': key, 'x-correlation-id': 'demo' },
    body: { string: typeof body === 'string' ? body : JSON.stringify(body) },
  });
  const result = await internalUnitsHttp(request, context);
  const response = new HttpResponse(result);
  expect(response.headers.get('x-correlation-id')).toBe('demo');
  return { status: response.status, body: await response.json() };
}

describe('Internal inventory endpoints', () => {
  it.each([false, true])(
    'allows exactly one winner for the last camera (by model: %s)',
    async (byModel) => {
      const save = vi.spyOn(repo, 'savePhysicalDevice');
      const book = (loanId: string) =>
        send(byModel ? { loanId } : { ...command, loanId }, 'test-only', byModel);
      const results = await Promise.all([book('loan-a'), book('loan-b')]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(save).toHaveBeenCalledTimes(2);
      expect(save.mock.calls[0][1]).toBeTruthy();
      expect(save.mock.calls[0][1]).toBe(save.mock.calls[1][1]);
      expect(await repo.countAvailableByModelId('eos-r6')).toBe(0);
      const winner = results.findIndex((r) => r.status === 200);
      const loanId = winner === 0 ? 'loan-a' : 'loan-b';
      expect(results[winner].body).toMatchObject({
        deviceId: 'eos-r6-01',
        status: 'reserved',
        currentLoanId: loanId,
      });
      expect(await send({ ...command, loanId, action: 'release' })).toMatchObject({
        status: 200,
        body: { status: 'available', currentLoanId: null },
      });
    }
  );

  it.each([false, true])(
    'checks service credentials before parsing requests (by model: %s)',
    async (byModel) => {
      expect((await send('invalid', 'wrong', byModel)).status).toBe(401);
      expect(getDeviceRepo).not.toHaveBeenCalled();
    }
  );

  it.each([
    'invalid JSON',
    null,
    {},
    { ...command, action: 'delete' },
    { ...command, loanId: ' ' },
  ])('rejects invalid input %#', async (body) => {
    expect((await send(body)).status).toBe(400);
    expect(getDeviceRepo).not.toHaveBeenCalled();
  });
  it('returns 404 if the unit is not in the supplied partition', async () => {
    expect((await send({ ...command, modelId: 'ipad-air' })).status).toBe(404);
  });
  it('rejects a release for the wrong loan', async () => {
    await send(command);
    expect((await send({ ...command, action: 'release', loanId: 'other' })).status).toBe(409);
  });
  it('does not expose internal database errors', async () => {
    vi.spyOn(repo, 'savePhysicalDevice').mockRejectedValueOnce(new Error('private'));
    expect(await send(command)).toEqual({ status: 500, body: { error: 'Internal server error' } });
  });
});
