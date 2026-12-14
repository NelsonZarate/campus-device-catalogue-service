import type { Container } from '@azure/cosmos';
import { expect, it, vi } from 'vitest';
import { demoInventory } from '../../scripts/seed';
import { ConcurrencyConflictError } from '../domain/errors';
import { CosmosDeviceRepo } from './cosmos-device-repo';

it('uses the Cosmos partition and IfMatch, mapping a stale write (412) to a conflict', async () => {
  const device = demoInventory().devices[0];
  const replace = vi.fn().mockRejectedValue({ code: 412 });
  const read = vi.fn().mockResolvedValue({ resource: { ...device, _etag: '"v1"' } });
  const item = vi.fn(() => ({ read, replace }));
  const container = { item } as unknown as Container;
  const repo = new CosmosDeviceRepo(container, container);
  const unit = await repo.findPhysicalDeviceById(device.id, device.modelId);
  expect(unit.etag).toBe('"v1"');
  await expect(repo.savePhysicalDevice(unit, unit.etag)).rejects.toThrow(ConcurrencyConflictError);
  expect(item).toHaveBeenLastCalledWith(device.id, device.modelId);
  expect(replace).toHaveBeenCalledWith(device, {
    accessCondition: { type: 'IfMatch', condition: '"v1"' },
  });
});
