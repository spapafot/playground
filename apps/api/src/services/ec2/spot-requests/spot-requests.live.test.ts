import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { SpotFleetEvent, SpotFleetInstance, SpotRequest } from './spot-requests-service.js';

const NAME_PREFIX = 'lc-ec2i-spot';
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const INSTANCE_TYPE = 't3.micro';
const TIMEOUT_MS = 15_000;
const POLL_INTERVAL_MS = 250;

const app = liveApp();
const createdRequests: string[] = [];
const createdTemplates: string[] = [];

async function send(path: string, method = 'GET', body?: unknown) {
  const response = await app.request(`/api/ec2${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : null) as never };
}

async function waitFor<Value>(
  read: () => Promise<Value>,
  matches: (value: Value) => boolean,
): Promise<Value> {
  const deadline = Date.now() + TIMEOUT_MS;
  for (;;) {
    const value = await read();
    if (matches(value) || Date.now() > deadline) return value;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

async function getRequest(requestId: string): Promise<SpotRequest> {
  const { body } = await send(`/spot-requests/${requestId}`);
  return (body as { spotRequest: SpotRequest }).spotRequest;
}

async function getInstances(fleetId: string): Promise<SpotFleetInstance[]> {
  const { body } = await send(`/spot-requests/fleets/${fleetId}/instances`);
  return (body as { instances: SpotFleetInstance[] }).instances;
}

async function findImageId(): Promise<string> {
  const { body } = await send('/images?scope=public');
  const { images } = body as { images: Array<{ imageId: string; name: string }> };
  return images.find((image) => /^al2023-ami-2023.*x86_64$/.test(image.name))?.imageId ?? '';
}

async function findDefaultGroupId(): Promise<string> {
  const { body } = await send('/network/security-groups');
  const { securityGroups } = body as {
    securityGroups: Array<{ groupId: string; groupName: string }>;
  };
  return securityGroups.find((group) => group.groupName === 'default')?.groupId ?? '';
}

async function createFleet(input: object): Promise<string> {
  const { status, body } = await send('/spot-requests/fleets', 'POST', {
    maintain: true,
    allocationStrategy: 'priceCapacityOptimized',
    terminateOnExpiry: false,
    tags: [{ key: 'Name', value: uniqueName(NAME_PREFIX) }],
    ...input,
  });
  expect(status).toBe(HTTP_CREATED);
  const { requestId } = body as { requestId: string };
  createdRequests.push(requestId);
  return requestId;
}

describeLive('EC2 Spot requests (live)', () => {
  afterAll(async () => {
    for (const requestId of createdRequests) {
      const request = await getRequest(requestId);
      if (request.state === 'cancelled') continue;
      const input = { requestIds: [requestId], terminateInstances: true };
      await send('/spot-requests/cancel', 'POST', input);
    }
    for (const templateId of createdTemplates)
      await send(`/launch-templates/${templateId}`, 'DELETE');
  }, 60_000);

  it('should fill a fleet again with the capacity it has, and keep its excess policy', async () => {
    // Arrange
    const fleetId = await createFleet({
      launchParameters: {
        imageId: await findImageId(),
        securityGroupIds: [await findDefaultGroupId()],
        ebsOptimized: false,
        detailedMonitoring: false,
      },
      pools: [{ instanceType: INSTANCE_TYPE }],
      targetCapacity: 1,
    });
    const [ended] = await waitFor(
      () => getInstances(fleetId),
      (instances) => instances.length === 1,
    );
    const path = `/spot-requests/fleets/${fleetId}/target-capacity`;
    const policy = await send(path, 'PUT', { terminateExcess: false });
    await waitFor(
      () => getRequest(fleetId),
      (request) => request.state === 'active',
    );
    await send('/instances/terminate', 'POST', { instanceIds: [ended?.instanceId] });
    await waitFor(
      () => getRequest(fleetId),
      (request) => request.fleet?.fulfilledCapacity === 0,
    );

    // Act
    const filled = await send(path, 'PUT', { targetCapacity: 1 });
    const { fleet } = await waitFor(
      () => getRequest(fleetId),
      (request) => request.fleet?.fulfilledCapacity === 1,
    );
    await send('/spot-requests/cancel', 'POST', {
      requestIds: [fleetId],
      terminateInstances: true,
    });

    // Assert
    expect([policy.status, filled.status]).toEqual([HTTP_NO_CONTENT, HTTP_NO_CONTENT]);
    expect(fleet).toMatchObject({
      targetCapacity: 1,
      fulfilledCapacity: 1,
      excessCapacityTermination: 'noTermination',
    });
  });

  it('should run a fleet, scale it down and cancel it with its instances', async () => {
    // Arrange
    const fleetId = await createFleet({
      launchParameters: {
        imageId: await findImageId(),
        securityGroupIds: [await findDefaultGroupId()],
        ebsOptimized: false,
        detailedMonitoring: true,
      },
      pools: [{ instanceType: INSTANCE_TYPE }],
      targetCapacity: 3,
    });
    const full = await waitFor(
      () => getInstances(fleetId),
      (instances) => instances.length === 3,
    );

    // Act
    const scaled = await send(`/spot-requests/fleets/${fleetId}/target-capacity`, 'PUT', {
      targetCapacity: 1,
      terminateExcess: true,
    });
    const rest = await waitFor(
      () => getInstances(fleetId),
      (instances) => instances.length === 1,
    );
    const { fleet } = await getRequest(fleetId);
    const cancelled = await send('/spot-requests/cancel', 'POST', {
      requestIds: [fleetId],
      terminateInstances: true,
    });
    const last = await waitFor(
      () => getRequest(fleetId),
      (request) => request.state === 'cancelled',
    );
    const history = (await send(`/spot-requests/fleets/${fleetId}/history`)).body as {
      events: SpotFleetEvent[];
    };

    // Assert
    expect(full).toHaveLength(3);
    expect([scaled.status, cancelled.status]).toEqual([HTTP_NO_CONTENT, HTTP_NO_CONTENT]);
    expect(rest).toHaveLength(1);
    expect(fleet).toMatchObject({ targetCapacity: 1, fulfilledCapacity: 1 });
    expect(last.state).toBe('cancelled');
    expect(history.events.map((event) => event.eventSubType)).toEqual(
      expect.arrayContaining(['submitted', 'launched', 'terminated', 'modify_succeeded']),
    );
    expect(history.events.at(-1)?.eventSubType).toBe('submitted');
  });

  it('should spread a diversified fleet of a template over its subnets', async () => {
    // Arrange
    const imageId = await findImageId();
    const subnets = (
      (await send('/network/subnets')).body as {
        subnets: Array<{ subnetId: string; availabilityZone: string; defaultForAz: boolean }>;
      }
    ).subnets
      .filter((subnet) => subnet.defaultForAz)
      .slice(0, 2);
    const template = await send('/launch-templates', 'POST', {
      launchTemplateName: uniqueName(NAME_PREFIX),
      data: { imageId, instanceType: INSTANCE_TYPE },
    });
    const { launchTemplateId } = (template.body as { launchTemplate: { launchTemplateId: string } })
      .launchTemplate;
    createdTemplates.push(launchTemplateId);

    // Act
    const fleetId = await createFleet({
      launchTemplate: { launchTemplateId, version: '1' },
      allocationStrategy: 'diversified',
      pools: subnets.map((subnet) => ({ subnetId: subnet.subnetId, weight: 2 })),
      targetCapacity: 4,
    });
    const members = await waitFor(
      () => getInstances(fleetId),
      (instances) => instances.length === 2,
    );

    // Assert
    const zones = await Promise.all(
      members.map(async ({ instanceId }) => {
        const { body } = await send(`/instances/${instanceId}`);
        return (body as { instance: { availabilityZone: string } }).instance.availabilityZone;
      }),
    );
    expect(zones.sort()).toEqual(subnets.map((subnet) => subnet.availabilityZone).sort());
    expect((await getRequest(fleetId)).fleet).toMatchObject({
      fulfilledCapacity: 4,
      launchTemplates: [{ launchTemplateId, version: '1' }],
    });
  });

  it('should cancel an instance request together with its instance', async () => {
    // Arrange
    const imageId = await findImageId();
    const launch = await send('/launch', 'POST', {
      count: 1,
      settings: {
        imageId,
        instanceType: INSTANCE_TYPE,
        spot: { requestType: 'one-time' },
      },
    });
    const [instanceId = ''] = (launch.body as { launch: { instanceIds: string[] } }).launch
      .instanceIds;
    const { body } = await send('/spot-requests');
    const request = (body as { spotRequests: SpotRequest[] }).spotRequests.find(
      (item) => item.instance?.instanceId === instanceId,
    );

    // Act
    const cancelled = await send('/spot-requests/cancel', 'POST', {
      requestIds: [request?.requestId],
      terminateInstances: true,
    });

    // Assert
    expect(request).toMatchObject({ persistence: 'one-time', instanceTypes: [INSTANCE_TYPE] });
    expect(cancelled.status).toBe(HTTP_NO_CONTENT);
    expect((await getRequest(request?.requestId ?? '')).state).toBe('cancelled');
    const instance = (await send(`/instances/${instanceId}`)).body as {
      instance: { state: string };
    };
    expect(['shutting-down', 'terminated']).toContain(instance.instance.state);
  });

  it('should answer prices per zone and placement scores', async () => {
    // Act
    const prices = await send(
      '/spot-requests/price-history?instanceType=m5.large&platform=Linux%2FUNIX&days=7',
    );
    const scores = await send('/spot-requests/placement-scores', 'POST', {
      targetCapacity: 10,
      inVcpus: false,
      instanceTypes: ['m5.large', 'm5.xlarge', 'c5.large'],
      regions: ['us-east-1', 'eu-west-1'],
      perZone: false,
    });

    // Assert
    const points = (prices.body as { prices: Array<{ availabilityZone: string; price: number }> })
      .prices;
    expect(new Set(points.map((point) => point.availabilityZone)).size).toBeGreaterThan(1);
    expect(points.every((point) => point.price > 0)).toBe(true);
    expect((scores.body as { scores: Array<{ region: string }> }).scores).toHaveLength(2);
  });

  it('should answer 404 for a request that does not exist', async () => {
    // Act
    const fleet = await send('/spot-requests/sfr-00000000-0000-0000-0000-00000000ffff');
    const instance = await send('/spot-requests/sir-0000000000000ffff');

    // Assert
    expect([fleet.status, instance.status]).toEqual([404, 404]);
  });
});
