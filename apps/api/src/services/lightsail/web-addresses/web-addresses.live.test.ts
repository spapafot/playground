import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { WebAddressAvailability, WebAddressSummary } from './web-addresses-service.js';

const NAME_PREFIX = 'lc-ls-wa';
const BASE = '/api/lightsail';
const POLL_INTERVAL_MS = 200;
const STATE_TIMEOUT_MS = 10_000;

const app = liveApp();
const instanceName = uniqueName(NAME_PREFIX);
const distributionNames = [uniqueName(NAME_PREFIX), uniqueName(NAME_PREFIX)] as const;
const createdNames = new Set<string>();

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`${BASE}${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function listWebAddresses(): Promise<WebAddressSummary[]> {
  const response = await send('/web-addresses');
  return ((await response.json()) as { webAddresses: WebAddressSummary[] }).webAddresses;
}

const findWebAddress = async (name: string) =>
  (await listWebAddresses()).find((item) => item.name === name);

async function waitForState(name: string, state: string): Promise<WebAddressSummary | undefined> {
  const deadline = Date.now() + STATE_TIMEOUT_MS;
  for (;;) {
    const webAddress = await findWebAddress(name);
    if (webAddress?.state === state || Date.now() > deadline) return webAddress;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

async function createWebAddress(name: string, needsParent = false): Promise<void> {
  const response = await send('/web-addresses', 'POST', { name, needsParent });
  expect(response.status, name).toBe(201);
  createdNames.add(name);
  await waitForState(name, 'UNATTACHED');
}

async function isAvailable(name: string): Promise<boolean> {
  const response = await send(`/web-addresses/${name}/availability`);
  return ((await response.json()) as { availability: WebAddressAvailability }).availability
    .isAvailable;
}

describeLive('Lightsail web addresses against the emulator', () => {
  beforeAll(async () => {
    await send('/instances', 'POST', {
      instanceNames: [instanceName],
      availabilityZone: 'us-east-1a',
      blueprintId: 'ubuntu_24_04',
      bundleId: 'nano_3_0',
    });
    for (const distributionName of distributionNames) {
      const response = await send('/distributions', 'POST', {
        distributionName,
        origin: { name: instanceName, protocolPolicy: 'http-only' },
        defaultCacheBehavior: { behavior: 'cache' },
        bundleId: 'small_1_0',
      });
      expect(response.status).toBe(201);
    }
  });

  afterAll(async () => {
    // A parent that is deleted before its child stays as an implicit one
    for (const name of [...createdNames].sort((name) => (name.includes('.') ? -1 : 1))) {
      await send(`/web-addresses/${name}/detach`, 'POST', {});
      await waitForState(name, 'UNATTACHED');
      await send(`/web-addresses/${name}`, 'DELETE');
    }
    for (const name of distributionNames) await send(`/distributions/${name}`, 'DELETE');
    await send(`/instances/${instanceName}`, 'DELETE');
  });

  it('should attach a web address, transfer it once a day, detach it and delete it', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);
    const [first, second] = distributionNames;
    const wasAvailable = await isAvailable(name);
    await createWebAddress(name);

    // Act
    const attached = await send(`/web-addresses/${name}/attach`, 'POST', {
      distributionName: first,
    });
    const afterAttach = await waitForState(name, 'ATTACHED');
    const deleteWhileAttached = await send(`/web-addresses/${name}`, 'DELETE');
    const deleteDistribution = await send(`/distributions/${first}`, 'DELETE');
    const loaded = { resourceArn: afterAttach?.attachedResource?.arn ?? null };
    const transferred = await send(`/web-addresses/${name}/transfer`, 'POST', {
      distributionName: second,
      loaded,
    });
    const afterTransfer = await waitForState(name, 'ATTACHED');
    const staleDetach = await send(`/web-addresses/${name}/detach`, 'POST', { loaded });
    const secondTransfer = await send(`/web-addresses/${name}/transfer`, 'POST', {
      distributionName: first,
    });
    const detached = await send(`/web-addresses/${name}/detach`, 'POST', {
      loaded: { resourceArn: afterTransfer?.attachedResource?.arn ?? null },
    });
    const afterDetach = await waitForState(name, 'UNATTACHED');
    const deleted = await send(`/web-addresses/${name}`, 'DELETE');

    // Assert
    expect([wasAvailable, attached.status, transferred.status]).toEqual([true, 204, 204]);
    expect(afterAttach?.attachedResource?.name).toBe(first);
    expect(afterTransfer?.attachedResource?.name).toBe(second);
    expect([
      deleteWhileAttached.status,
      deleteDistribution.status,
      staleDetach.status,
      secondTransfer.status,
    ]).toEqual([409, 409, 409, 409]);
    expect([detached.status, deleted.status]).toEqual([204, 204]);
    expect(afterDetach?.attachedResource).toBeNull();
    expect(await findWebAddress(name)).toBeUndefined();
  });

  it('should hold the parent of a child as implicit until it is claimed', async () => {
    // Arrange
    const parent = uniqueName(NAME_PREFIX);
    const child = `blog.${parent}`;

    // Act
    const childWithoutParent = await send('/web-addresses', 'POST', {
      name: child,
      needsParent: true,
    });
    await createWebAddress(child);
    const implicit = await findWebAddress(parent);
    await createWebAddress(parent);
    const claimed = await findWebAddress(parent);
    const taken = await send('/web-addresses', 'POST', { name: parent });
    await send(`/web-addresses/${parent}`, 'DELETE');
    const deletedWithChild = await findWebAddress(parent);
    await createWebAddress(parent);

    // Assert
    expect(childWithoutParent.status).toBe(404);
    expect(implicit?.state).toBe('IMPLICIT');
    expect(claimed?.state).toBe('UNATTACHED');
    expect(taken.status).toBe(409);
    expect(deletedWithChild?.state).toBe('IMPLICIT');
    expect(await isAvailable(parent)).toBe(false);
  });
});
