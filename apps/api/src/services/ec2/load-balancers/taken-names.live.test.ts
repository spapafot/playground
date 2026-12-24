import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { ListenerSummary } from './listeners-service.js';

const app = liveApp();
const suffix = uniqueName('n').slice(-10);
const names = {
  application: `lc-ec2s-${suffix}-app`,
  network: `lc-ec2s-${suffix}-net`,
  gateway: `lc-ec2s-${suffix}-gwy`,
  classic: `lc-ec2s-${suffix}-clb`,
  gatewayGroup: `lc-ec2s-${suffix}-gtg`,
};
const OK_ACTION = {
  type: 'fixed-response',
  statusCode: '200',
  contentType: 'text/plain',
  messageBody: 'ok',
};

type Elbv2Type = 'application' | 'network' | 'gateway';

let subnetIds: string[] = [];
let vpcId = '';

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`/api/ec2${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function readJson<Body>(response: Response, status = 200): Promise<Body> {
  const text = await response.text();
  expect(response.status, text).toBe(status);
  return JSON.parse(text) as Body;
}

function create(type: Elbv2Type, listeners: unknown[]): Promise<Response> {
  return Promise.resolve(
    send('/load-balancers', 'POST', { name: names[type], type, subnetIds, listeners }),
  );
}

async function listenersOf(name: string): Promise<ListenerSummary[]> {
  const response = await send(`/load-balancers/elbv2/${name}/listeners`);
  return (await readJson<{ listeners: ListenerSummary[] }>(response)).listeners;
}

async function arnOf(name: string): Promise<string> {
  const response = await send(`/load-balancers/elbv2/${name}`);
  return (await readJson<{ loadBalancer: { arn: string } }>(response)).loadBalancer.arn;
}

function classicBody(instancePort: number) {
  return {
    name: names.classic,
    scheme: 'internal',
    subnetIds: subnetIds.slice(0, 1),
    listeners: [{ protocol: 'TCP', port: 80, instanceProtocol: 'TCP', instancePort }],
    healthCheck: {
      target: `TCP:${instancePort}`,
      interval: 30,
      timeout: 5,
      unhealthyThreshold: 2,
      healthyThreshold: 10,
    },
    attributes: {
      crossZoneLoadBalancing: true,
      connectionDraining: { enabled: false, timeout: 300 },
    },
  };
}

// CreateLoadBalancer answers with the existing load balancer when the settings are the same
describeLive('EC2 load balancers with a taken name against the emulator', () => {
  beforeAll(async () => {
    const { subnets } = await readJson<{
      subnets: Array<{ subnetId: string; vpcId: string; defaultForAz: boolean }>;
    }>(await send('/network/subnets'));
    const defaults = subnets.filter((subnet) => subnet.defaultForAz);
    vpcId = defaults[0]?.vpcId ?? '';
    subnetIds = defaults.slice(0, 2).map((subnet) => subnet.subnetId);
  });

  afterAll(async () => {
    for (const type of ['application', 'network', 'gateway'] as const) {
      await send(`/load-balancers/elbv2/${names[type]}`, 'DELETE');
    }
    await send(`/load-balancers/classic/${names.classic}`, 'DELETE');
    await send(`/target-groups/${names.gatewayGroup}`, 'DELETE');
  });

  it('should add nothing to an existing Application Load Balancer and not delete it', async () => {
    await readJson(
      await create('application', [{ protocol: 'HTTP', port: 80, action: OK_ACTION }]),
      201,
    );
    const arn = await arnOf(names.application);

    const accepted = await create('application', [
      { protocol: 'HTTP', port: 8080, action: OK_ACTION },
    ]);
    const refused = await create('application', [
      { protocol: 'HTTP', port: 80, action: OK_ACTION },
    ]);

    expect(await readJson(accepted, 409)).toMatchObject({
      error: { code: 'DuplicateLoadBalancerName' },
    });
    expect(refused.status).toBe(409);
    expect(await arnOf(names.application)).toBe(arn);
    expect((await listenersOf(names.application)).map(({ port }) => port)).toEqual([80]);
  });

  it('should keep an existing Network Load Balancer without listeners as it is', async () => {
    await readJson(await create('network', []), 201);
    const arn = await arnOf(names.network);
    const missingGroup = `${arn.split(':loadbalancer/')[0]}:targetgroup/lc-ec2s-none/0000000000000000`;

    const again = await create('network', [
      {
        protocol: 'TCP',
        port: 80,
        action: { type: 'forward', targetGroups: [{ arn: missingGroup }] },
      },
    ]);

    expect(again.status).toBe(409);
    expect(await arnOf(names.network)).toBe(arn);
    expect(await listenersOf(names.network)).toEqual([]);
  });

  it('should keep an existing Gateway Load Balancer and its listener', async () => {
    const { targetGroup } = await readJson<{ targetGroup: { arn: string } }>(
      await send('/target-groups', 'POST', {
        name: names.gatewayGroup,
        targetType: 'instance',
        protocol: 'GENEVE',
        port: 6081,
        vpcId,
      }),
      201,
    );
    const listener = { action: { type: 'forward', targetGroups: [{ arn: targetGroup.arn }] } };
    await readJson(await create('gateway', [listener]), 201);
    const arn = await arnOf(names.gateway);

    const again = await create('gateway', [listener]);

    expect(again.status).toBe(409);
    expect(await arnOf(names.gateway)).toBe(arn);
    expect(await listenersOf(names.gateway)).toHaveLength(1);
  });

  it('should keep the listeners and the health check of an existing Classic Load Balancer', async () => {
    await readJson(await send('/load-balancers/classic', 'POST', classicBody(80)), 201);

    const same = await send('/load-balancers/classic', 'POST', classicBody(80));
    const other = await send('/load-balancers/classic', 'POST', classicBody(8080));

    expect([same.status, other.status]).toEqual([409, 409]);
    expect(await readJson(await send(`/load-balancers/classic/${names.classic}`))).toMatchObject({
      loadBalancer: {
        listeners: [{ port: 80, instancePort: 80 }],
        healthCheck: { target: 'TCP:80' },
      },
    });
  });
});
