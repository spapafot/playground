import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { RegisteredTarget, TargetGroupSummary } from './target-groups-service.js';

const NAME_PREFIX = 'lc-ec2-lb';
const MAX_NAME_LENGTH = 32;
// An address inside the default VPC's 172.31.0.0/16
const TARGET_IP = '172.31.0.200';

const app = liveApp();
const name = uniqueName(NAME_PREFIX).slice(0, MAX_NAME_LENGTH);
const takenName = `lc-ec2s-${uniqueName('g').slice(-10)}`;
let created = false;

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`/api/ec2/target-groups${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function getJson<Body>(path: string): Promise<Body> {
  const response = await send(path);
  expect(response.status).toBe(200);
  return (await response.json()) as Body;
}

async function defaultVpcId(): Promise<string> {
  const response = await app.request('/api/ec2/network/vpcs');
  const { vpcs } = (await response.json()) as {
    vpcs: Array<{ vpcId: string; isDefault: boolean }>;
  };
  return vpcs.find((vpc) => vpc.isDefault)?.vpcId ?? '';
}

describeLive('EC2 target groups against the emulator', () => {
  afterAll(async () => {
    if (created) await send(`/${name}`, 'DELETE');
    await send(`/${takenName}`, 'DELETE');
  });

  it('should create an IP target group with a registered target', async () => {
    const response = await send('', 'POST', {
      name,
      targetType: 'ip',
      protocol: 'HTTP',
      port: 80,
      protocolVersion: 'HTTP2',
      ipAddressType: 'ipv4',
      vpcId: await defaultVpcId(),
      healthCheck: {
        protocol: 'HTTP',
        port: 'traffic-port',
        path: '/health',
        healthyThreshold: 3,
        unhealthyThreshold: 2,
        timeout: 5,
        interval: 30,
        successCodes: '200-299',
      },
      tags: [{ key: 'env', value: 'live' }],
      targets: [{ id: TARGET_IP, port: 8080 }],
    });
    created = response.status === 201;
    const { targetGroup } = await getJson<{ targetGroup: TargetGroupSummary }>(`/${name}`);
    const { targets } = await getJson<{ targets: RegisteredTarget[] }>(`/${name}/targets`);

    expect(response.status).toBe(201);
    expect(targetGroup).toMatchObject({
      targetType: 'ip',
      protocol: 'HTTP',
      protocolVersion: 'HTTP2',
      loadBalancers: [],
      healthCheck: { path: '/health', successCodes: '200-299', healthyThreshold: 3 },
    });
    // No listener uses the group yet, so the target is unused
    expect(targets).toEqual([
      expect.objectContaining({ id: TARGET_IP, port: 8080, state: 'unused' }),
    ]);
  });

  // CreateTargetGroup answers with the existing group when the settings are the same
  it('should not touch the group when its name is used again', async () => {
    const again = (targets: unknown[]) =>
      send('', 'POST', {
        name: takenName,
        targetType: 'ip',
        protocol: 'HTTP',
        port: 80,
        vpcId,
        targets,
      });
    const vpcId = await defaultVpcId();
    const first = await again([{ id: TARGET_IP, port: 8080 }]);
    const before = await getJson<{ targetGroup: TargetGroupSummary }>(`/${takenName}`);

    const accepted = await again([{ id: TARGET_IP, port: 9090 }]);
    const refused = await again([{ id: 'not-an-address', port: 80 }]);

    const after = await getJson<{ targetGroup: TargetGroupSummary }>(`/${takenName}`);
    const { targets } = await getJson<{ targets: RegisteredTarget[] }>(`/${takenName}/targets`);
    expect(first.status).toBe(201);
    expect([accepted.status, refused.status]).toEqual([409, 409]);
    expect(await accepted.json()).toMatchObject({ error: { code: 'DuplicateTargetGroupName' } });
    expect(after).toEqual(before);
    expect(targets.map(({ port }) => port)).toEqual([8080]);
  });

  it('should change the health check and the attributes', async () => {
    const healthCheck = await send(`/${name}/health-check`, 'PATCH', {
      healthCheck: {
        protocol: 'HTTP',
        port: '8081',
        path: '/ready',
        unhealthyThreshold: 3,
        timeout: 6,
        interval: 20,
        successCodes: '200',
      },
    });
    const secondHealthCheck = await send(`/${name}/health-check`, 'PATCH', {
      healthCheck: { healthyThreshold: 4 },
    });
    const refused = await send(`/${name}/health-check`, 'PATCH', { healthCheck: { timeout: 25 } });
    const attributes = await send(`/${name}/attributes`, 'PUT', {
      attributes: [
        { key: 'deregistration_delay.timeout_seconds', value: '10' },
        { key: 'stickiness.enabled', value: 'true' },
      ],
    });
    const { targetGroup } = await getJson<{ targetGroup: TargetGroupSummary }>(`/${name}`);
    const read = await getJson<{ attributes: Array<{ key: string; value: string }> }>(
      `/${name}/attributes`,
    );

    expect([healthCheck.status, secondHealthCheck.status]).toEqual([204, 204]);
    // The current interval is 20 seconds
    expect(refused.status).toBe(400);
    expect(attributes.status).toBe(204);
    expect(targetGroup.healthCheck).toMatchObject({
      port: '8081',
      path: '/ready',
      healthyThreshold: 4,
      unhealthyThreshold: 3,
      interval: 20,
    });
    expect(read.attributes).toEqual(
      expect.arrayContaining([
        { key: 'deregistration_delay.timeout_seconds', value: '10' },
        { key: 'stickiness.enabled', value: 'true' },
      ]),
    );
  });

  it('should replace the tags, deregister the target and delete the group', async () => {
    const tagged = await send(`/${name}/tags`, 'PUT', { tags: [{ key: 'team', value: 'b5' }] });
    const tags = await getJson<{ tags: unknown }>(`/${name}/tags`);
    const deregistered = await send(`/${name}/targets/deregister`, 'POST', {
      targets: [{ id: TARGET_IP, port: 8080 }],
    });
    const deleted = await send(`/${name}`, 'DELETE');
    created = deleted.status !== 204;
    const missing = await send(`/${name}`);

    expect(tagged.status).toBe(204);
    expect(tags).toEqual({ tags: [{ key: 'team', value: 'b5' }] });
    expect(deregistered.status).toBe(204);
    expect(deleted.status).toBe(204);
    expect(missing.status).toBe(404);
  });
});
