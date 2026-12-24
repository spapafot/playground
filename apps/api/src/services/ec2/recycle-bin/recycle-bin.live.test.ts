import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { RecycledResource } from './recycled-resources-service.js';
import type { RetentionRule } from './retention-rules-service.js';

// Every rule here matches a tag of its own, so it keeps no resource of another test. No test may
// lock a rule: a locked one stays in the emulator for at least 7 days.
const TAG = { key: 'lc-ec2s-bin', value: uniqueName('lc-ec2s') };
const AVAILABILITY_ZONE = 'us-east-1a';
const STATE_TIMEOUT_MS = 20_000;
const POLL_INTERVAL_MS = 250;

const app = liveApp();
const ruleIds: string[] = [];
const volumeIds: string[] = [];

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`/api/ec2${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function getJson<T>(path: string): Promise<T> {
  const response = await send(path);
  expect(response.status).toBe(200);
  return (await response.json()) as T;
}

async function waitFor<T>(read: () => Promise<T | undefined>): Promise<T> {
  const deadline = Date.now() + STATE_TIMEOUT_MS;
  for (;;) {
    const value = await read();
    if (value !== undefined) return value;
    if (Date.now() > deadline) throw new Error('The emulator did not reach the expected state.');
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

async function createRule(body: object): Promise<string> {
  const response = await send('/recycle-bin/rules', 'POST', { resourceTags: [TAG], ...body });
  expect(response.status).toBe(201);
  const { rule } = (await response.json()) as { rule: { ruleId: string } };
  ruleIds.push(rule.ruleId);
  return rule.ruleId;
}

async function waitForAvailableRule(ruleId: string): Promise<RetentionRule> {
  return waitFor(async () => {
    const { rule } = await getJson<{ rule: RetentionRule }>(`/recycle-bin/rules/${ruleId}`);
    return rule.status === 'available' ? rule : undefined;
  });
}

function findRecycledVolume(volumeId: string) {
  return async (): Promise<RecycledResource | undefined> => {
    const { resources } = await getJson<{ resources: RecycledResource[] }>(
      '/recycle-bin/resources?resourceType=EBS_VOLUME',
    );
    return resources.find(({ resourceId }) => resourceId === volumeId);
  };
}

describeLive('Recycle Bin against the emulator', () => {
  afterAll(async () => {
    // The rules first, or the volumes would go back to the bin
    for (const ruleId of ruleIds) await send(`/recycle-bin/rules/${ruleId}`, 'DELETE');
    for (const volumeId of volumeIds) await send(`/volumes/${volumeId}`, 'DELETE');
  });

  it('should create, list, change and delete a retention rule', async () => {
    const ruleId = await createRule({
      name: 'nightly',
      description: 'Keep snapshots',
      resourceType: 'EBS_SNAPSHOT',
      retentionDays: 14,
      tags: [{ key: 'team', value: 'ops' }],
    });
    const created = await waitForAvailableRule(ruleId);
    const { rules } = await getJson<{ rules: RetentionRule[] }>('/recycle-bin/rules');
    const updated = await send(`/recycle-bin/rules/${ruleId}`, 'PATCH', {
      name: 'weekly',
      retentionDays: 7,
    });
    const changed = await waitForAvailableRule(ruleId);
    const deleted = await send(`/recycle-bin/rules/${ruleId}`, 'DELETE');
    const missing = await send(`/recycle-bin/rules/${ruleId}`);

    expect(created).toMatchObject({
      name: 'nightly',
      description: 'Keep snapshots',
      retentionDays: 14,
      resourceTags: [TAG],
      lockState: 'unlocked',
    });
    expect(rules.map((rule) => rule.ruleId)).toContain(ruleId);
    expect(updated.status).toBe(204);
    expect(changed).toMatchObject({
      name: 'weekly',
      description: 'Keep snapshots',
      retentionDays: 7,
      resourceTags: [TAG],
    });
    expect(changed.tags).toContainEqual({ key: 'team', value: 'ops' });
    expect([deleted.status, missing.status]).toEqual([204, 404]);
  });

  it('should replace the tags of a rule', async () => {
    const ruleId = await createRule({ name: 'tags', resourceType: 'EC2_IMAGE', retentionDays: 1 });
    const tags = [{ key: 'team', value: 'web' }];

    const saved = await send(`/recycle-bin/rules/${ruleId}/tags`, 'PUT', { tags });
    const { rule } = await getJson<{ rule: RetentionRule }>(`/recycle-bin/rules/${ruleId}`);

    expect(saved.status).toBe(204);
    expect(rule).toMatchObject({ name: null, tags });
  });

  it('should keep a deleted volume and restore it with its tags', async () => {
    const ruleId = await createRule({ resourceType: 'EBS_VOLUME', retentionDays: 2 });
    await waitForAvailableRule(ruleId);
    const created = await send('/volumes', 'POST', {
      availabilityZone: AVAILABILITY_ZONE,
      volumeType: 'gp3',
      sizeGiB: 1,
      tags: [TAG],
    });
    expect(created.status).toBe(201);
    const { volume } = (await created.json()) as { volume: { volumeId: string } };
    const { volumeId } = volume;
    volumeIds.push(volumeId);
    await waitFor(async () => {
      const detail = await getJson<{ volume: { state: string } }>(`/volumes/${volumeId}`);
      return detail.volume.state === 'available' ? true : undefined;
    });

    const deleted = await send(`/volumes/${volumeId}`, 'DELETE');
    const recycled = await waitFor(findRecycledVolume(volumeId));
    const restored = await send(`/recycle-bin/resources/EBS_VOLUME/${volumeId}/restore`, 'POST');
    const detail = await getJson<{ volume: { tags: unknown } }>(`/volumes/${volumeId}`);

    expect([deleted.status, restored.status]).toEqual([204, 204]);
    expect(recycled).toMatchObject({ sizeGiB: 1, volumeId: null });
    const keptDays =
      (Date.parse(recycled.exitsAt ?? '') - Date.parse(recycled.enteredAt ?? '')) / 86_400_000;
    expect(keptDays).toBe(2);
    expect(detail.volume.tags).toEqual([TAG]);
    expect(await findRecycledVolume(volumeId)()).toBeUndefined();
  });

  it.each([
    ['EBS_SNAPSHOT', 'snap-0000000000000ffff'],
    ['EC2_IMAGE', 'ami-0000000000000ffff'],
    ['EBS_VOLUME', 'vol-0000000000000ffff'],
  ])('should say that a resource of type %s is not in the bin', async (type, resourceId) => {
    const response = await send(`/recycle-bin/resources/${type}/${resourceId}/restore`, 'POST');
    const { error } = (await response.json()) as { error: { message: string } };

    expect(response.status).toBe(404);
    expect(error.message).toContain(`${resourceId} is no longer in the Recycle Bin.`);
  });
});
