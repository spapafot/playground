import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { createLiveLambdaHelpers, LAMBDA_LIVE_TEST_TIMEOUT_MS } from '../../../test/live-lambda.js';
import type { RegisteredTarget, TargetGroupSummary } from './target-groups-service.js';

const ACTIVE_TIMEOUT_MS = 10_000;
const app = liveApp();
const lambda = createLiveLambdaHelpers(app);

const suffix = uniqueName('t').slice(-10);
const names = {
  function: `lc-ec2s-${suffix}-fn`,
  lambdaGroup: `lc-ec2s-${suffix}-fn`,
  albGroup: `lc-ec2s-${suffix}-alb`,
  optimizedGroup: `lc-ec2s-${suffix}-opt`,
  refusedGroup: `lc-ec2s-${suffix}-bad`,
  alb: `lc-ec2s-${suffix}-app`,
  nlb: `lc-ec2s-${suffix}-net`,
};

let functionArn = '';
let vpcId = '';
let subnetIds: string[] = [];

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

async function createGroup(body: object): Promise<TargetGroupSummary> {
  const response = await send('/target-groups', 'POST', body);
  return (await readJson<{ targetGroup: TargetGroupSummary }>(response, 201)).targetGroup;
}

async function listTargets(name: string): Promise<RegisteredTarget[]> {
  const response = await send(`/target-groups/${name}/targets`);
  return (await readJson<{ targets: RegisteredTarget[] }>(response)).targets;
}

/** Creates a load balancer that forwards to one target group and returns its ARN and URL. */
async function createForwarder(
  name: string,
  type: 'application' | 'network',
  targetGroupArn: string,
): Promise<{ arn: string; url: string }> {
  await readJson(
    await send('/load-balancers', 'POST', {
      name,
      type,
      scheme: 'internet-facing',
      subnetIds,
      listeners: [
        {
          protocol: type === 'application' ? 'HTTP' : 'TCP',
          port: 80,
          action: { type: 'forward', targetGroups: [{ arn: targetGroupArn }] },
        },
      ],
    }),
    201,
  );
  return vi.waitFor(
    async () => {
      const { loadBalancer } = await readJson<{
        loadBalancer: { arn: string; state: string; dnsName: string };
      }>(await send(`/load-balancers/elbv2/${name}`));
      expect(loadBalancer.state).toBe('active');
      // The emulator puts the address and port of its first listener in the DNS name
      return { arn: loadBalancer.arn, url: `http://${loadBalancer.dnsName}` };
    },
    { timeout: ACTIVE_TIMEOUT_MS },
  );
}

describeLive('EC2 target types against the emulator', () => {
  beforeAll(async () => {
    functionArn = await lambda.createLoggingFunction(names.function);
    const { subnets } = await readJson<{
      subnets: Array<{ subnetId: string; vpcId: string; defaultForAz: boolean }>;
    }>(await send('/network/subnets'));
    const defaults = subnets.filter((subnet) => subnet.defaultForAz);
    vpcId = defaults[0]?.vpcId ?? '';
    subnetIds = defaults.slice(0, 2).map((subnet) => subnet.subnetId);
  }, LAMBDA_LIVE_TEST_TIMEOUT_MS);

  afterAll(async () => {
    for (const name of [names.nlb, names.alb]) {
      await send(`/load-balancers/elbv2/${name}`, 'DELETE');
    }
    for (const name of [
      names.lambdaGroup,
      names.albGroup,
      names.optimizedGroup,
      names.refusedGroup,
    ]) {
      await send(`/target-groups/${name}`, 'DELETE');
    }
    await lambda.deleteLoggingFunction(names.function);
  }, LAMBDA_LIVE_TEST_TIMEOUT_MS);

  it(
    'should reach a function through both load balancers in a row',
    async () => {
      // Arrange
      const lambdaGroup = await createGroup({
        name: names.lambdaGroup,
        targetType: 'lambda',
        targets: [{ id: functionArn }],
      });
      const alb = await createForwarder(names.alb, 'application', lambdaGroup.arn);
      const albGroup = await createGroup({
        name: names.albGroup,
        targetType: 'alb',
        protocol: 'TCP',
        port: 80,
        vpcId,
        healthCheck: {
          protocol: 'HTTP',
          port: 'traffic-port',
          path: '/',
          healthyThreshold: 5,
          unhealthyThreshold: 2,
          timeout: 6,
          interval: 30,
          successCodes: '200',
        },
        targets: [{ id: alb.arn, port: 80 }],
      });
      const nlb = await createForwarder(names.nlb, 'network', albGroup.arn);

      // Act
      await fetch(`${alb.url}/through-alb`);
      await fetch(`${nlb.url}/through-nlb`);

      // Assert
      expect(await lambda.functionStatementIds(names.function)).toEqual([
        expect.stringMatching(/^AWS-ALB_Invoke-targetgroup-/),
      ]);
      expect(await lambda.waitForLogMessage(names.function, '/through-alb')).toBe(true);
      expect(await lambda.waitForLogMessage(names.function, '/through-nlb')).toBe(true);
      expect(await listTargets(names.albGroup)).toEqual([
        expect.objectContaining({ id: alb.arn, port: 80 }),
      ]);
    },
    LAMBDA_LIVE_TEST_TIMEOUT_MS,
  );

  it('should turn the health checks of a Lambda target group on and off', async () => {
    const healthCheck = {
      enabled: true,
      path: '/health',
      healthyThreshold: 4,
      unhealthyThreshold: 3,
      timeout: 20,
      interval: 40,
      successCodes: '200',
    };
    const turnedOn = await send(`/target-groups/${names.lambdaGroup}/health-check`, 'PUT', {
      healthCheck,
    });
    const on = await readJson<{ targetGroup: TargetGroupSummary }>(
      await send(`/target-groups/${names.lambdaGroup}`),
    );
    const turnedOff = await send(`/target-groups/${names.lambdaGroup}/health-check`, 'PUT', {
      healthCheck: { ...healthCheck, enabled: false },
    });
    const off = await readJson<{ targetGroup: TargetGroupSummary }>(
      await send(`/target-groups/${names.lambdaGroup}`),
    );

    expect([turnedOn.status, turnedOff.status]).toEqual([204, 204]);
    expect(on.targetGroup.healthCheck).toMatchObject({ enabled: true, path: '/health' });
    expect(off.targetGroup.healthCheck.enabled).toBe(false);
  });

  it('should store the port of the target optimizer', async () => {
    const group = await createGroup({
      name: names.optimizedGroup,
      targetType: 'ip',
      protocol: 'HTTP',
      port: 80,
      vpcId,
      targetControlPort: 9000,
    });

    expect(group.targetControlPort).toBe(9000);
  });

  it('should leave no target group behind when the function does not exist', async () => {
    const response = await send('/target-groups', 'POST', {
      name: names.refusedGroup,
      targetType: 'lambda',
      targets: [{ id: `${functionArn}-missing` }],
    });
    const group = await send(`/target-groups/${names.refusedGroup}`);

    expect(response.status).toBe(404);
    expect(group.status).toBe(404);
  });
});
