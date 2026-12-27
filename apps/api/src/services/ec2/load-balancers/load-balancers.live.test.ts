import {
  DeleteVolumeCommand,
  DescribeImagesCommand,
  DescribeInstancesCommand,
  DescribeVolumesCommand,
  DetachVolumeCommand,
  EC2Client,
  RunInstancesCommand,
  TerminateInstancesCommand,
} from '@aws-sdk/client-ec2';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type {
  RegisteredTarget,
  TargetGroupSummary,
} from '../target-groups/target-groups-service.js';
import type {
  ClassicAttributes,
  ClassicInstanceHealth,
  ClassicLoadBalancerDetail,
} from './classic-load-balancers-service.js';
import type { RuleSummary } from './listener-actions.js';
import type { ListenerSummary } from './listeners-service.js';
import type { InstanceOption, LoadBalancerSummary } from './load-balancers-service.js';

const NAME_PREFIX = 'lc-ec2-lb';
const MAX_NAME_LENGTH = 32;
// t3.micro is offered in us-east-1a and us-east-1b only
const INSTANCE_TYPE = 't3.micro';
const AVAILABILITY_ZONE = 'us-east-1a';
const STATE_TIMEOUT_MS = 10_000;
const POLL_INTERVAL_MS = 250;
const HTTP_BAD_REQUEST = 400;
// A target is healthy only when something answers the health checks
const WEB_SERVER_USER_DATA = [
  '#!/bin/bash',
  'dnf install -y httpd',
  'echo ready > /var/www/html/index.html',
  'systemctl enable --now httpd',
].join('\n');

const app = liveApp();
const config = loadConfig();
const factory = new ClientFactory(config, new EmulatorConnection(config));
const getSeedClient = factory.provider('ec2-lb-live', (base) => new EC2Client(base));

function shortName(): string {
  return uniqueName(NAME_PREFIX).slice(0, MAX_NAME_LENGTH);
}

const albName = shortName();
const gatewayName = shortName();
const classicName = shortName();
const targetGroupName = shortName();
const geneveGroupName = shortName();
let instanceId = '';
let rootVolumeId = '';
let vpcId = '';
let subnetIds: string[] = [];
let groupId = '';
let targetGroupArn = '';
let geneveGroupArn = '';

function forwardTo(arn: string) {
  return { type: 'forward', targetGroups: [{ arn }] };
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`/api/ec2${path}`, {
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

async function waitFor<Value>(
  read: () => Promise<Value>,
  matches: (value: Value) => boolean,
): Promise<Value> {
  const deadline = Date.now() + STATE_TIMEOUT_MS;
  for (;;) {
    const value = await read();
    if (matches(value) || Date.now() > deadline) return value;
    await sleep(POLL_INTERVAL_MS);
  }
}

async function findAl2023Image(): Promise<string> {
  const response = await getSeedClient().send(
    new DescribeImagesCommand({
      Owners: ['amazon'],
      Filters: [
        { Name: 'name', Values: ['al2023-ami-2023*'] },
        { Name: 'architecture', Values: ['x86_64'] },
      ],
    }),
  );
  return response.Images?.[0]?.ImageId ?? '';
}

async function rootVolumeOf(id: string): Promise<string> {
  const response = await getSeedClient().send(
    new DescribeInstancesCommand({ Filters: [{ Name: 'instance-id', Values: [id] }] }),
  );
  return response.Reservations?.[0]?.Instances?.[0]?.BlockDeviceMappings?.[0]?.Ebs?.VolumeId ?? '';
}

async function deleteRootVolume(): Promise<void> {
  if (!rootVolumeId) return;
  const volumeState = async () =>
    (
      await getSeedClient().send(
        new DescribeVolumesCommand({ Filters: [{ Name: 'volume-id', Values: [rootVolumeId] }] }),
      )
    ).Volumes?.[0]?.State;
  if ((await volumeState()) === 'in-use') {
    await getSeedClient().send(new DetachVolumeCommand({ VolumeId: rootVolumeId, Force: true }));
    await waitFor(volumeState, (state) => state === 'available');
  }
  if ((await volumeState()) === 'available') {
    await getSeedClient().send(new DeleteVolumeCommand({ VolumeId: rootVolumeId }));
  }
}

describeLive('EC2 load balancers against the emulator', () => {
  beforeAll(async () => {
    const run = await getSeedClient().send(
      new RunInstancesCommand({
        ImageId: await findAl2023Image(),
        InstanceType: INSTANCE_TYPE,
        MinCount: 1,
        MaxCount: 1,
        Placement: { AvailabilityZone: AVAILABILITY_ZONE },
        UserData: Buffer.from(WEB_SERVER_USER_DATA).toString('base64'),
        TagSpecifications: [
          { ResourceType: 'instance', Tags: [{ Key: 'Name', Value: shortName() }] },
        ],
      }),
    );
    instanceId = run.Instances?.[0]?.InstanceId ?? '';
    rootVolumeId = await waitFor(
      () => rootVolumeOf(instanceId),
      (volumeId) => volumeId !== '',
    );
    const { vpcs } = await getJson<{ vpcs: Array<{ vpcId: string; isDefault: boolean }> }>(
      '/network/vpcs',
    );
    vpcId = vpcs.find((vpc) => vpc.isDefault)?.vpcId ?? '';
    const { subnets } = await getJson<{ subnets: Array<{ subnetId: string }> }>(
      `/network/subnets?vpcId=${vpcId}`,
    );
    subnetIds = subnets.map((subnet) => subnet.subnetId);
    const { securityGroups } = await getJson<{
      securityGroups: Array<{ groupId: string; groupName: string }>;
    }>(`/network/security-groups?vpcId=${vpcId}`);
    groupId = securityGroups.find((group) => group.groupName === 'default')?.groupId ?? '';
  });

  afterAll(async () => {
    await send(`/load-balancers/elbv2/${albName}/attributes`, 'PUT', {
      attributes: [{ key: 'deletion_protection.enabled', value: 'false' }],
    });
    await send(`/load-balancers/elbv2/${albName}`, 'DELETE');
    await send(`/load-balancers/elbv2/${gatewayName}`, 'DELETE');
    await send(`/load-balancers/classic/${classicName}`, 'DELETE');
    await sleep(POLL_INTERVAL_MS);
    await send(`/target-groups/${targetGroupName}`, 'DELETE');
    await send(`/target-groups/${geneveGroupName}`, 'DELETE');
    if (instanceId) {
      await getSeedClient().send(new TerminateInstancesCommand({ InstanceIds: [instanceId] }));
      await waitFor(
        async () =>
          (
            await getSeedClient().send(
              new DescribeInstancesCommand({
                Filters: [{ Name: 'instance-id', Values: [instanceId] }],
              }),
            )
          ).Reservations?.[0]?.Instances?.[0]?.State?.Name,
        (state) => state === 'terminated',
      );
    }
    await deleteRootVolume();
  });

  it('should offer the running instance to the target pickers', async () => {
    const { instances } = await waitFor(
      () => getJson<{ instances: InstanceOption[] }>('/load-balancers/instances'),
      (body) => body.instances.some((instance) => instance.instanceId === instanceId),
    );

    expect(instances.find((instance) => instance.instanceId === instanceId)).toMatchObject({
      availabilityZone: AVAILABILITY_ZONE,
      vpcId,
    });
  });

  it('should create an Application Load Balancer that forwards to a target group', async () => {
    const group = await send('/target-groups', 'POST', {
      name: targetGroupName,
      targetType: 'instance',
      protocol: 'HTTP',
      port: 80,
      vpcId,
      targets: [{ id: instanceId }],
    });
    targetGroupArn = ((await group.json()) as { targetGroup: TargetGroupSummary }).targetGroup.arn;
    const created = await send('/load-balancers', 'POST', {
      name: albName,
      type: 'application',
      scheme: 'internet-facing',
      subnetIds: subnetIds.slice(0, 2),
      securityGroupIds: [groupId],
      listeners: [{ protocol: 'HTTP', port: 80, action: forwardTo(targetGroupArn) }],
      tags: [{ key: 'env', value: 'live' }],
    });
    const active = await waitFor(
      () =>
        getJson<{ loadBalancer: LoadBalancerSummary }>(`/load-balancers/elbv2/${albName}`).then(
          (body) => body.loadBalancer,
        ),
      (loadBalancer) => loadBalancer.state === 'active',
    );
    const { loadBalancers } = await getJson<{ loadBalancers: LoadBalancerSummary[] }>(
      '/load-balancers',
    );
    const { targetGroup } = await getJson<{ targetGroup: TargetGroupSummary }>(
      `/target-groups/${targetGroupName}`,
    );

    expect(group.status).toBe(201);
    expect(created.status).toBe(201);
    expect(active).toMatchObject({ type: 'application', scheme: 'internet-facing', vpcId });
    expect(active.dnsName).toMatch(/^127\.0\.0\.1:\d+$/);
    expect(loadBalancers.map((loadBalancer) => loadBalancer.name)).toContain(albName);
    expect(targetGroup.loadBalancers.map((loadBalancer) => loadBalancer.name)).toEqual([albName]);
  });

  it('should report the target healthy once the listener uses its group', async () => {
    const targets = await waitFor(
      () =>
        getJson<{ targets: RegisteredTarget[] }>(`/target-groups/${targetGroupName}/targets`).then(
          (body) => body.targets,
        ),
      (list) => list[0]?.state === 'healthy',
    );

    expect(targets).toEqual([expect.objectContaining({ id: instanceId, state: 'healthy' })]);
  });

  it('should refuse to delete a target group that a listener uses', async () => {
    const response = await send(`/target-groups/${targetGroupName}`, 'DELETE');

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      error: { message: expect.stringContaining(`forwards to ${targetGroupName}.`) as string },
    });
  });

  it('should add a listener with a path rule, then delete the rule and the listener', async () => {
    const added = await send(`/load-balancers/elbv2/${albName}/listeners`, 'POST', {
      protocol: 'HTTP',
      port: 8080,
      action: forwardTo(targetGroupArn),
    });
    const { listener } = (await added.json()) as { listener: ListenerSummary };
    const rulePath = `/load-balancers/elbv2/${albName}/listeners/${listener.listenerId}/rules`;
    const rule = await send(rulePath, 'POST', {
      priority: 10,
      conditions: [{ field: 'path-pattern', values: ['/api/*'] }],
      action: forwardTo(targetGroupArn),
    });
    const { rules } = await getJson<{ rules: RuleSummary[] }>(rulePath);
    const ruleId = rules[0]?.ruleId ?? '';
    const deletedRule = await send(`${rulePath}/${ruleId}`, 'DELETE');
    const deletedListener = await send(
      `/load-balancers/elbv2/${albName}/listeners/${listener.listenerId}`,
      'DELETE',
    );
    const { listeners } = await getJson<{ listeners: ListenerSummary[] }>(
      `/load-balancers/elbv2/${albName}/listeners`,
    );

    expect(added.status).toBe(201);
    expect(rule.status).toBe(201);
    expect(rules.map((entry) => entry.priority)).toEqual(['10', 'default']);
    expect(rules[0]?.conditions).toEqual([
      {
        field: 'path-pattern',
        values: ['/api/*'],
        queryStrings: [],
        headerName: null,
        isRegex: false,
      },
    ]);
    expect(deletedRule.status).toBe(204);
    expect(deletedListener.status).toBe(204);
    expect(listeners.map((entry) => entry.port)).toEqual([80]);
    expect(listeners[0]?.defaultActions[0]?.targetGroups[0]?.name).toBe(targetGroupName);
  });

  it('should enforce deletion protection and edit the other attributes', async () => {
    const path = `/load-balancers/elbv2/${albName}`;
    const changed = await send(`${path}/attributes`, 'PUT', {
      attributes: [
        { key: 'deletion_protection.enabled', value: 'true' },
        { key: 'idle_timeout.timeout_seconds', value: '120' },
        { key: 'routing.http2.enabled', value: 'false' },
        { key: 'routing.http.drop_invalid_header_fields.enabled', value: 'true' },
      ],
    });
    const refused = await send(path, 'DELETE');
    const { attributes } = await getJson<{ attributes: Array<{ key: string; value: string }> }>(
      `${path}/attributes`,
    );
    const unprotected = await send(`${path}/attributes`, 'PUT', {
      attributes: [{ key: 'deletion_protection.enabled', value: 'false' }],
    });

    expect(changed.status).toBe(204);
    expect(refused.status).toBe(HTTP_BAD_REQUEST);
    expect(attributes).toEqual(
      expect.arrayContaining([
        { key: 'deletion_protection.enabled', value: 'true' },
        { key: 'idle_timeout.timeout_seconds', value: '120' },
        { key: 'routing.http2.enabled', value: 'false' },
        { key: 'routing.http.drop_invalid_header_fields.enabled', value: 'true' },
      ]),
    );
    expect(unprotected.status).toBe(204);
  });

  it('should set the security groups and replace the tags', async () => {
    const path = `/load-balancers/elbv2/${albName}`;
    const { loadBalancer: before } = await getJson<{ loadBalancer: LoadBalancerSummary }>(path);
    const groups = await send(`${path}/security-groups`, 'PATCH', {
      addedGroupIds: [groupId],
      removedGroupIds: before.securityGroups.filter((id) => id !== groupId),
    });
    const { loadBalancer: after } = await getJson<{ loadBalancer: LoadBalancerSummary }>(path);
    const tagged = await send(`${path}/tags`, 'PUT', { tags: [{ key: 'team', value: 'b5' }] });
    const tags = await getJson<{ tags: unknown }>(`${path}/tags`);

    expect(groups.status).toBe(204);
    expect(after.securityGroups).toEqual([groupId]);
    expect(tagged.status).toBe(204);
    expect(tags).toEqual({ tags: [{ key: 'team', value: 'b5' }] });
  });

  it('should create a Gateway Load Balancer whose listener forwards to a GENEVE group', async () => {
    const group = await send('/target-groups', 'POST', {
      name: geneveGroupName,
      targetType: 'instance',
      protocol: 'GENEVE',
      port: 6081,
      vpcId,
      healthCheck: {
        protocol: 'TCP',
        port: 'traffic-port',
        healthyThreshold: 5,
        unhealthyThreshold: 2,
        timeout: 5,
        interval: 10,
      },
    });
    geneveGroupArn = ((await group.json()) as { targetGroup: TargetGroupSummary }).targetGroup.arn;
    const created = await send('/load-balancers', 'POST', {
      name: gatewayName,
      type: 'gateway',
      subnetIds: subnetIds.slice(0, 1),
      listeners: [{ action: forwardTo(geneveGroupArn) }],
    });
    const { listeners } = await getJson<{ listeners: ListenerSummary[] }>(
      `/load-balancers/elbv2/${gatewayName}/listeners`,
    );

    expect(group.status).toBe(201);
    expect(created.status).toBe(201);
    expect(listeners).toEqual([expect.objectContaining({ protocol: null, port: null })]);
  });

  it('should create a Classic Load Balancer with listeners, health check and instances', async () => {
    const created = await send('/load-balancers/classic', 'POST', {
      name: classicName,
      scheme: 'internet-facing',
      subnetIds: subnetIds.slice(0, 2),
      securityGroupIds: [groupId],
      listeners: [{ protocol: 'HTTP', port: 80, instanceProtocol: 'HTTP', instancePort: 80 }],
      healthCheck: {
        target: 'HTTP:80/index.html',
        interval: 5,
        timeout: 2,
        unhealthyThreshold: 2,
        healthyThreshold: 10,
      },
      instanceIds: [instanceId],
      attributes: {
        crossZoneLoadBalancing: true,
        connectionDraining: { enabled: true, timeout: 300 },
      },
      tags: [{ key: 'env', value: 'live' }],
    });
    const path = `/load-balancers/classic/${classicName}`;
    const { loadBalancer } = await getJson<{ loadBalancer: ClassicLoadBalancerDetail }>(path);
    const { instances } = await getJson<{ instances: ClassicInstanceHealth[] }>(
      `${path}/instance-health`,
    );
    const { attributes } = await getJson<{ attributes: ClassicAttributes }>(`${path}/attributes`);
    const { loadBalancers } = await getJson<{ loadBalancers: LoadBalancerSummary[] }>(
      '/load-balancers',
    );

    expect(created.status).toBe(201);
    expect(loadBalancer).toMatchObject({
      type: 'classic',
      vpcId,
      listeners: [{ protocol: 'HTTP', port: 80, instanceProtocol: 'HTTP', instancePort: 80 }],
      healthCheck: { target: 'HTTP:80/index.html', interval: 5, timeout: 2 },
      instanceIds: [instanceId],
    });
    expect(loadBalancer.availabilityZones.map((zone) => zone.subnetId).sort()).toEqual(
      subnetIds.slice(0, 2).sort(),
    );
    expect(instances.map((instance) => instance.instanceId)).toEqual([instanceId]);
    expect(attributes).toMatchObject({
      crossZoneLoadBalancing: true,
      connectionDraining: { enabled: true, timeout: 300 },
    });
    expect(loadBalancers.find((entry) => entry.name === classicName)?.type).toBe('classic');
  });

  it('should edit the Classic listeners, health check, attributes and instances', async () => {
    const path = `/load-balancers/classic/${classicName}`;
    const listener = await send(`${path}/listeners`, 'POST', {
      protocol: 'TCP',
      port: 8080,
      instanceProtocol: 'TCP',
      instancePort: 8080,
    });
    const removedListener = await send(`${path}/listeners/8080`, 'DELETE');
    const healthCheck = await send(`${path}/health-check`, 'PATCH', {
      healthCheck: { target: 'TCP:80', unhealthyThreshold: 3 },
    });
    const secondHealthCheck = await send(`${path}/health-check`, 'PATCH', {
      healthCheck: { healthyThreshold: 4 },
    });
    const attributes = await send(`${path}/attributes`, 'PATCH', {
      crossZoneLoadBalancing: false,
      connectionDraining: { enabled: false, timeout: 60 },
    });
    const secondAttributes = await send(`${path}/attributes`, 'PATCH', { idleTimeout: 90 });
    const deregistered = await send(`${path}/instances/deregister`, 'POST', {
      instanceIds: [instanceId],
    });
    const { loadBalancer } = await getJson<{ loadBalancer: ClassicLoadBalancerDetail }>(path);
    const read = await getJson<{ attributes: ClassicAttributes }>(`${path}/attributes`);
    const tags = await getJson<{ tags: unknown }>(`${path}/tags`);

    expect(listener.status).toBe(204);
    expect(removedListener.status).toBe(204);
    expect([healthCheck.status, secondHealthCheck.status]).toEqual([204, 204]);
    expect([attributes.status, secondAttributes.status]).toEqual([204, 204]);
    expect(deregistered.status).toBe(204);
    expect(loadBalancer.listeners.map((entry) => entry.port)).toEqual([80]);
    expect(loadBalancer.healthCheck).toMatchObject({
      target: 'TCP:80',
      unhealthyThreshold: 3,
      healthyThreshold: 4,
    });
    expect(loadBalancer.instanceIds).toEqual([]);
    expect(read.attributes).toEqual({
      crossZoneLoadBalancing: false,
      connectionDraining: { enabled: false, timeout: 60 },
      idleTimeout: 90,
    });
    expect(tags).toEqual({ tags: [{ key: 'env', value: 'live' }] });
  });

  it('should move a Classic Load Balancer to other subnets', async () => {
    const path = `/load-balancers/classic/${classicName}`;
    const zoneIds = async () => {
      const { loadBalancer } = await getJson<{ loadBalancer: ClassicLoadBalancerDetail }>(path);
      return loadBalancer.availabilityZones.map((zone) => zone.subnetId).sort();
    };
    const [firstId] = await zoneIds();
    const added = await send(`${path}/subnets`, 'PATCH', {
      addedSubnetIds: subnetIds.filter((id) => id !== firstId),
    });
    const both = await zoneIds();
    const moved = await send(`${path}/subnets`, 'PATCH', {
      removedSubnetIds: subnetIds.slice(0, 1),
    });

    expect([added.status, moved.status]).toEqual([204, 204]);
    expect(both).toEqual([...subnetIds].sort());
    expect(await zoneIds()).toEqual(subnetIds.slice(1));
  });

  it('should delete the load balancers and answer 404 afterwards', async () => {
    const alb = await send(`/load-balancers/elbv2/${albName}`, 'DELETE');
    const classic = await send(`/load-balancers/classic/${classicName}`, 'DELETE');
    const missingAlb = await send(`/load-balancers/elbv2/${albName}`);
    const missingClassic = await send(`/load-balancers/classic/${classicName}`);

    expect(alb.status).toBe(204);
    expect(classic.status).toBe(204);
    expect(missingAlb.status).toBe(404);
    expect(missingClassic.status).toBe(404);
  });
});
