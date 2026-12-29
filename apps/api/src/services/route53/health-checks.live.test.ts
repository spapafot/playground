import {
  DescribeSecurityGroupsCommand,
  DescribeSubnetsCommand,
  EC2Client,
  type Subnet,
} from '@aws-sdk/client-ec2';
import {
  CreateListenerCommand,
  CreateLoadBalancerCommand,
  DeleteLoadBalancerCommand,
  ElasticLoadBalancingV2Client,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { loadConfig } from '../../config.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { describeLive, uniqueName } from '../../test/live-emulator.js';
import type { HealthCheckDto, HealthCheckSettings } from './health-checks/health-check-mappers.js';
import type { HealthCheckSourceDto } from './health-checks/health-check-sources-service.js';
import type { CheckerObservation, HealthStatus } from './health-checks/health-status-service.js';
import {
  ask,
  CREATED,
  createRecords,
  createZone,
  deleteCreatedZones,
  errorOf,
  NO_CONTENT,
  read,
  record,
  send,
  TIMEOUT_MS,
} from './route53-live-zones.js';

/** A source needs up to 45 seconds until it can be used. */
const SOURCE_TIMEOUT_MS = 120_000;
const STATUS_WAIT = { timeout: 45_000, interval: 1000 };
/** A load balancer name has at most 32 characters. */
const LOAD_BALANCER_NAME_LENGTH = 32;

const config = loadConfig();
const clients = new ClientFactory(config, new EmulatorConnection(config));
const elb = clients.provider('route53-live-elb', (base) => new ElasticLoadBalancingV2Client(base));
const ec2 = clients.provider('route53-live-ec2', (base) => new EC2Client(base));
const cleanUps: Array<() => Promise<unknown>> = [];

let subnets: Subnet[] = [];
/** The port on which the emulator serves the load balancer. */
let loadBalancerPort = 0;

async function createHealthCheck(settings: Partial<HealthCheckSettings>): Promise<HealthCheckDto> {
  const response = await send('POST', '/health-checks', {
    settings: { requestInterval: 10, failureThreshold: 1, ...settings },
    tags: { Name: uniqueName('pg-r53-live') },
  });
  const body = (await response.json()) as { healthCheck: HealthCheckDto };
  expect(response.status, JSON.stringify(body)).toBe(CREATED);
  cleanUps.push(() => send('DELETE', `/health-checks/${body.healthCheck.id}`));
  return body.healthCheck;
}

/** A health check of the load balancer, or of a port where nothing answers. */
function toEndpoint(port: number): Partial<HealthCheckSettings> {
  return { type: 'HTTP', domainName: 'localhost', port };
}

async function waitForStatus(id: string, isHealthy: boolean): Promise<void> {
  await vi.waitFor(async () => {
    const { statuses } = await read<{ statuses: HealthStatus[] }>('/health-check-statuses');
    expect(statuses.find(({ healthCheckId }) => healthCheckId === id)?.isHealthy).toBe(isHealthy);
  }, STATUS_WAIT);
}

async function readCheckers(id: string): Promise<CheckerObservation[]> {
  const { checkers } = await read<{ checkers: { current: CheckerObservation[] } }>(
    `/health-checks/${id}/checkers`,
  );
  return checkers.current;
}

describeLive('Route 53 health checks', () => {
  beforeAll(async () => {
    const found = await ec2().send(
      new DescribeSubnetsCommand({ Filters: [{ Name: 'default-for-az', Values: ['true'] }] }),
    );
    subnets = (found.Subnets ?? []).slice(0, 2);
    const { LoadBalancers = [] } = await elb().send(
      new CreateLoadBalancerCommand({
        Name: uniqueName('pg-r53').slice(0, LOAD_BALANCER_NAME_LENGTH),
        Subnets: subnets.map(({ SubnetId }) => SubnetId ?? ''),
      }),
    );
    const { LoadBalancerArn = '', DNSName = '' } = LoadBalancers[0] ?? {};
    cleanUps.push(() => elb().send(new DeleteLoadBalancerCommand({ LoadBalancerArn })));
    await elb().send(
      new CreateListenerCommand({
        LoadBalancerArn,
        Protocol: 'HTTP',
        Port: 80,
        DefaultActions: [{ Type: 'fixed-response', FixedResponseConfig: { StatusCode: '200' } }],
      }),
    );
    loadBalancerPort = Number(DNSName.split(':')[1]);
  }, TIMEOUT_MS);

  afterAll(async () => {
    await deleteCreatedZones();
    for (const cleanUp of cleanUps.reverse()) await cleanUp().catch(() => undefined);
  }, SOURCE_TIMEOUT_MS);

  it(
    'should be healthy for a load balancer, and unhealthy after it was inverted',
    async () => {
      // Arrange
      const check = await createHealthCheck(toEndpoint(loadBalancerPort));

      // Act and assert
      await waitForStatus(check.id, true);
      await vi.waitFor(async () => {
        const observations = await readCheckers(check.id);
        expect(observations.length).toBeGreaterThan(0);
        expect(observations[0]?.status).toMatch(/^Success/);
      }, STATUS_WAIT);
      const inversion = await send('PUT', `/health-checks/${check.id}/switches`, {
        isInverted: true,
      });
      expect(inversion.status).toBe(NO_CONTENT);
      await waitForStatus(check.id, false);
    },
    TIMEOUT_MS * 2,
  );

  it('should change one setting and keep the others', async () => {
    // Arrange
    const check = await createHealthCheck({
      ...toEndpoint(loadBalancerPort),
      type: 'HTTP_STR_MATCH',
      path: '/health',
      searchString: 'fine',
      regions: ['us-east-1', 'us-west-1', 'eu-west-1'],
    });
    const { id, name, ...settings } = check;
    const newName = `${name ?? ''}-2`;

    // Act
    const update = await send('PUT', `/health-checks/${id}`, {
      name: newName,
      settings: { ...settings, path: null, failureThreshold: 4 },
      loaded: { name, settings },
    });

    // Assert
    expect(update.status, await update.text()).toBe(NO_CONTENT);
    const { healthCheck } = await read<{ healthCheck: HealthCheckDto }>(`/health-checks/${id}`);
    expect(healthCheck).toEqual({
      ...check,
      name: newName,
      version: 2,
      path: null,
      failureThreshold: 4,
    });
  });

  it(
    'should answer with the secondary record when the primary one is unhealthy',
    async () => {
      // Arrange
      const zone = await createZone();
      const check = await createHealthCheck(toEndpoint(loadBalancerPort));
      await waitForStatus(check.id, true);
      const name = `www.${zone.name}`;
      const primary = record({
        name,
        setIdentifier: 'primary',
        routing: { policy: 'failover', role: 'PRIMARY' },
        healthCheckId: check.id,
      });
      await createRecords(zone, [
        primary,
        {
          ...primary,
          setIdentifier: 'secondary',
          values: ['203.0.113.2'],
          routing: { policy: 'failover', role: 'SECONDARY' },
          healthCheckId: null,
        },
      ]);
      expect((await ask(zone, name)).values).toEqual(['203.0.113.1']);

      // Act
      await send('PUT', `/health-checks/${check.id}/switches`, { isInverted: true });

      // Assert
      await vi.waitFor(
        async () => expect((await ask(zone, name)).values).toEqual(['203.0.113.2']),
        STATUS_WAIT,
      );
    },
    TIMEOUT_MS * 2,
  );

  it(
    'should reach a private endpoint through a health check source',
    async () => {
      // Arrange
      const vpcId = subnets[0]?.VpcId ?? '';
      const { SecurityGroups = [] } = await ec2().send(
        new DescribeSecurityGroupsCommand({
          Filters: [
            { Name: 'vpc-id', Values: [vpcId] },
            { Name: 'group-name', Values: ['default'] },
          ],
        }),
      );
      const name = uniqueName('pg-r53-live');
      const readSource = async () =>
        (
          await read<{ healthCheckSources: HealthCheckSourceDto[] }>('/health-check-sources')
        ).healthCheckSources.find((source) => source.name === name);

      // Act
      const creation = await send('POST', '/health-check-sources', {
        name,
        vpcId,
        subnets: subnets.map(({ SubnetId, AvailabilityZoneId }) => ({
          subnetId: SubnetId,
          availabilityZoneId: AvailabilityZoneId,
          securityGroupIds: [SecurityGroups[0]?.GroupId],
        })),
      });
      const { healthCheckSource } = (await creation.json()) as {
        healthCheckSource: HealthCheckSourceDto;
      };
      expect(creation.status, JSON.stringify(healthCheckSource)).toBe(CREATED);
      const sourceId = healthCheckSource.id;
      cleanUps.push(() => send('DELETE', `/health-check-sources/${sourceId}`));
      await vi.waitFor(async () => expect((await readSource())?.status).toBe('CREATE_COMPLETED'), {
        timeout: SOURCE_TIMEOUT_MS / 2,
        interval: 1000,
      });
      const check = await createHealthCheck({
        ...toEndpoint(loadBalancerPort),
        isPrivateEndpoint: true,
        healthCheckSourceId: sourceId,
      });

      // Assert
      expect(healthCheckSource).toMatchObject({ name, vpcId });
      expect(check).toMatchObject({ isPrivateEndpoint: true, healthCheckSourceId: sourceId });
      await waitForStatus(check.id, true);
      const refusal = await send('DELETE', `/health-check-sources/${sourceId}`);
      expect(refusal.status).toBe(400);
      expect((await errorOf(refusal)).message).toContain('is used by 1 health check');
      expect((await readSource())?.status).toBe('CREATE_COMPLETED');
    },
    SOURCE_TIMEOUT_MS,
  );
});
