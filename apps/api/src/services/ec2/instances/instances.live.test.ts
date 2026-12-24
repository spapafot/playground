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
import {
  CreateInstanceProfileCommand,
  DeleteInstanceProfileCommand,
  IAMClient,
} from '@aws-sdk/client-iam';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { MetricSeries } from '../../shared/metric-data.js';
import type {
  ConsoleOutput,
  InstanceBlockDevice,
  InstanceDetail,
  InstanceSecurityGroupRule,
  InstanceSummary,
} from './instances-service.js';

const NAME_PREFIX = 'lc-ec2-inst';
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
// t3.micro is offered in us-east-1a and us-east-1b only
const INSTANCE_TYPE = 't3.micro';
const RESIZED_INSTANCE_TYPE = 't3.small';
const AVAILABILITY_ZONE = 'us-east-1a';
const STATE_TIMEOUT_MS = 10_000;
const POLL_INTERVAL_MS = 250;
const JPEG_MAGIC = 'ffd8';
// The emulator publishes the AWS/EC2 metrics about 2 s after launch; this leaves a margin
const METRICS_TIMEOUT_MS = 15_000;
const HOUR_MS = 3_600_000;
const BASIC_MONITORING_PERIOD_SECONDS = 300;

const app = liveApp();
const config = loadConfig();
const factory = new ClientFactory(config, new EmulatorConnection(config));
const getSeedClient = factory.provider('ec2-instances-live', (base) => new EC2Client(base));
const getIamClient = factory.provider('ec2-instances-live-iam', (base) => new IAMClient(base));

let instanceId = '';
let rootVolumeId = '';
let instanceProfileName = '';
let instanceProfileArn = '';

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function send(path: string, method: string, body?: unknown) {
  return app.request(`/api/ec2/instances${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function getJson<Body>(path: string): Promise<Body> {
  const response = await send(path, 'GET');
  expect(response.status).toBe(200);
  return (await response.json()) as Body;
}

async function getDetail(): Promise<InstanceDetail> {
  return (await getJson<{ instance: InstanceDetail }>(`/${instanceId}`)).instance;
}

async function waitForDetail(
  matches: (instance: InstanceDetail) => boolean,
): Promise<InstanceDetail> {
  const deadline = Date.now() + STATE_TIMEOUT_MS;
  for (;;) {
    const instance = await getDetail();
    if (matches(instance) || Date.now() > deadline) return instance;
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
  const imageId = response.Images?.[0]?.ImageId;
  if (!imageId) throw new Error('The emulator has no Amazon Linux 2023 x86_64 AMI.');
  return imageId;
}

/** RunInstances answers before the root volume exists; it shows on a later read. */
async function waitForRootVolume(): Promise<string> {
  const deadline = Date.now() + STATE_TIMEOUT_MS;
  for (;;) {
    const response = await getSeedClient().send(
      new DescribeInstancesCommand({ Filters: [{ Name: 'instance-id', Values: [instanceId] }] }),
    );
    const mapping = response.Reservations?.[0]?.Instances?.[0]?.BlockDeviceMappings?.[0];
    const volumeId = mapping?.Ebs?.VolumeId;
    if (volumeId || Date.now() > deadline) return volumeId ?? '';
    await sleep(POLL_INTERVAL_MS);
  }
}

async function volumeState(volumeId: string): Promise<string | undefined> {
  const response = await getSeedClient().send(
    new DescribeVolumesCommand({ Filters: [{ Name: 'volume-id', Values: [volumeId] }] }),
  );
  return response.Volumes?.[0]?.State;
}

describeLive('EC2 instances against the emulator', () => {
  beforeAll(async () => {
    const name = uniqueName(NAME_PREFIX);
    const run = await getSeedClient().send(
      new RunInstancesCommand({
        ImageId: await findAl2023Image(),
        InstanceType: INSTANCE_TYPE,
        MinCount: 1,
        MaxCount: 1,
        Placement: { AvailabilityZone: AVAILABILITY_ZONE },
        UserData: Buffer.from('#!/bin/bash\necho first\n').toString('base64'),
        TagSpecifications: [{ ResourceType: 'instance', Tags: [{ Key: 'Name', Value: name }] }],
      }),
    );
    instanceId = run.Instances?.[0]?.InstanceId ?? '';
    rootVolumeId = await waitForRootVolume();
    instanceProfileName = uniqueName(NAME_PREFIX);
    const profile = await getIamClient().send(
      new CreateInstanceProfileCommand({ InstanceProfileName: instanceProfileName }),
    );
    instanceProfileArn = profile.InstanceProfile?.Arn ?? '';
  });

  afterAll(async () => {
    // The test terminates through the API; this cleans up when it failed half-way
    if (instanceId) {
      await send(`/${instanceId}/termination-protection`, 'PUT', { enabled: false });
      await getSeedClient().send(new TerminateInstancesCommand({ InstanceIds: [instanceId] }));
    }
    if (rootVolumeId && (await volumeState(rootVolumeId)) === 'in-use') {
      await sleep(STATE_TIMEOUT_MS / 5);
      await getSeedClient().send(new DetachVolumeCommand({ VolumeId: rootVolumeId }));
      await sleep(STATE_TIMEOUT_MS / 5);
    }
    if (rootVolumeId && (await volumeState(rootVolumeId)) === 'available') {
      await getSeedClient().send(new DeleteVolumeCommand({ VolumeId: rootVolumeId }));
    }
    if (instanceProfileName) {
      await getIamClient().send(
        new DeleteInstanceProfileCommand({ InstanceProfileName: instanceProfileName }),
      );
    }
  });

  it('should list the instance and give its details once it runs', async () => {
    const running = await waitForDetail(
      (instance) => instance.state === 'running' && instance.statusChecks?.instanceStatus === 'ok',
    );
    const { instances } = await getJson<{ instances: InstanceSummary[] }>('');

    expect(instances.map((instance) => instance.instanceId)).toContain(instanceId);
    expect(running).toMatchObject({
      instanceType: INSTANCE_TYPE,
      availabilityZone: AVAILABILITY_ZONE,
      statusChecks: { systemStatus: 'ok', instanceStatus: 'ok' },
      terminationProtection: false,
      shutdownBehavior: 'stop',
      lifecycle: 'normal',
      vcpus: 2,
    });
    expect(running.name).toMatch(/^lc-ec2-inst-/);
    expect(running.imageName).toMatch(/^al2023-ami/);
    expect(running.instanceArn).toBe(
      `arn:aws:ec2:us-east-1:${running.ownerId}:instance/${instanceId}`,
    );
    expect(running.networkInterfaces[0]?.deviceIndex).toBe(0);
  });

  it('should answer 404 for an instance that does not exist', async () => {
    const response = await send('/i-0000000000000ffff', 'GET');

    expect(response.status).toBe(404);
  });

  it('should refuse termination while termination protection is on', async () => {
    const protect = await send(`/${instanceId}/termination-protection`, 'PUT', { enabled: true });
    const terminate = await send('/terminate', 'POST', { instanceIds: [instanceId] });
    const unprotect = await send(`/${instanceId}/termination-protection`, 'PUT', {
      enabled: false,
    });

    expect(protect.status).toBe(HTTP_NO_CONTENT);
    expect(terminate.status).toBe(HTTP_BAD_REQUEST);
    expect(await terminate.json()).toMatchObject({ error: { code: 'OperationNotPermitted' } });
    expect(unprotect.status).toBe(HTTP_NO_CONTENT);
  });

  it('should refuse hibernation for an instance launched without it', async () => {
    const response = await send('/hibernate', 'POST', { instanceIds: [instanceId] });

    expect(response.status).toBe(HTTP_BAD_REQUEST);
    expect(await response.json()).toMatchObject({
      error: { code: 'UnsupportedHibernationConfiguration' },
    });
  });

  it('should change the type and user data of the stopped instance, then start it', async () => {
    const stop = await send('/stop', 'POST', { instanceIds: [instanceId] });
    await waitForDetail((instance) => instance.state === 'stopped');
    const resize = await send(`/${instanceId}/instance-type`, 'PUT', {
      instanceType: RESIZED_INSTANCE_TYPE,
    });
    const before = await getJson<{ userData: string }>(`/${instanceId}/user-data`);
    const edit = await send(`/${instanceId}/user-data`, 'PUT', {
      userData: 'echo second\n',
      loaded: before,
    });
    const staleEdit = await send(`/${instanceId}/user-data`, 'PUT', {
      userData: 'echo stale\n',
      loaded: before,
    });
    const after = await getJson<{ userData: string }>(`/${instanceId}/user-data`);
    const start = await send('/start', 'POST', { instanceIds: [instanceId] });
    const started = await waitForDetail((instance) => instance.state === 'running');

    expect([stop.status, resize.status, edit.status, start.status]).toEqual([
      HTTP_NO_CONTENT,
      HTTP_NO_CONTENT,
      HTTP_NO_CONTENT,
      HTTP_NO_CONTENT,
    ]);
    expect(before.userData).toBe('#!/bin/bash\necho first\n');
    expect(staleEdit.status).toBe(409);
    expect(after.userData).toBe('echo second\n');
    expect(started.instanceType).toBe(RESIZED_INSTANCE_TYPE);
  });

  it('should change the attributes, metadata options and monitoring', async () => {
    const groupId = (await getDetail()).securityGroups[0]?.groupId ?? '';
    const responses = await Promise.all([
      send(`/${instanceId}/shutdown-behavior`, 'PUT', { behavior: 'terminate' }),
      send(`/${instanceId}/source-dest-check`, 'PUT', { enabled: false }),
      send(`/${instanceId}/security-groups`, 'PUT', {
        loadedGroupIds: [groupId],
        groupIds: [groupId],
      }),
      send(`/${instanceId}/metadata-options`, 'PUT', {
        httpEndpoint: 'enabled',
        httpTokens: 'optional',
        httpPutResponseHopLimit: 3,
        httpProtocolIpv6: 'disabled',
        instanceMetadataTags: 'enabled',
      }),
      send(`/${instanceId}/monitoring`, 'PUT', { enabled: true }),
    ]);
    const changed = await waitForDetail(
      (instance) =>
        instance.monitoring === 'enabled' && instance.metadataOptions?.state === 'applied',
    );

    expect(responses.map((response) => response.status)).toEqual(
      Array(responses.length).fill(HTTP_NO_CONTENT),
    );
    expect(changed).toMatchObject({
      shutdownBehavior: 'terminate',
      sourceDestCheck: false,
      networkInterfaces: [{ sourceDestCheck: false }],
      monitoring: 'enabled',
      metadataOptions: {
        httpTokens: 'optional',
        httpPutResponseHopLimit: 3,
        instanceMetadataTags: 'enabled',
      },
    });
  });

  it('should follow the source/destination check of the primary network interface', async () => {
    const networkInterfaceId = (await getDetail()).networkInterfaces[0]?.networkInterfaceId ?? '';
    const response = await app.request(`/api/ec2/network-interfaces/${networkInterfaceId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourceDestCheck: true }),
    });

    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect(await getDetail()).toMatchObject({
      sourceDestCheck: true,
      networkInterfaces: [{ sourceDestCheck: true }],
    });
  });

  it('should answer the ENA settings of the network interface', async () => {
    const networkInterfaceId = (await getDetail()).networkInterfaces[0]?.networkInterfaceId ?? '';
    const response = await app.request(`/api/ec2/network-interfaces/${networkInterfaceId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enaExpress: { enabled: true, udpEnabled: true } }),
    });

    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect((await getDetail()).networkInterfaces).toEqual([
      expect.objectContaining({ networkInterfaceId, enaExpress: true, enaExpressUdp: true }),
    ]);
  });

  it('should answer the four metrics of the root volume', async () => {
    const end = Date.now();
    const start = end - 3_600_000;
    const { volumeMetrics } = await getJson<{
      volumeMetrics: Array<{ volumeId: string; metrics: Array<{ id: string }> }>;
    }>(`/${instanceId}/volume-metrics?startTime=${start}&endTime=${end}&period=60`);

    expect(volumeMetrics).toHaveLength(1);
    expect(volumeMetrics[0]?.volumeId).toBe(await waitForRootVolume());
    expect(volumeMetrics[0]?.metrics.map((metric) => metric.id)).toEqual([
      'readThroughput',
      'writeThroughput',
      'readOperations',
      'writeOperations',
    ]);
  });

  it('should associate, replace and remove an IAM instance profile', async () => {
    const { instanceProfiles } = await getJson<{
      instanceProfiles: Array<{ arn: string }>;
    }>('/instance-profiles');
    const associate = await send(`/${instanceId}/iam-instance-profile`, 'PUT', {
      instanceProfileArn,
    });
    const associated = await waitForDetail(
      (instance) => instance.iamInstanceProfileArn === instanceProfileArn,
    );
    const replace = await send(`/${instanceId}/iam-instance-profile`, 'PUT', {
      instanceProfileArn,
    });
    const remove = await send(`/${instanceId}/iam-instance-profile`, 'PUT', {
      instanceProfileArn: null,
    });
    const removed = await waitForDetail((instance) => instance.iamInstanceProfileArn === null);

    expect(instanceProfiles.map((profile) => profile.arn)).toContain(instanceProfileArn);
    expect([associate.status, replace.status, remove.status]).toEqual([
      HTTP_NO_CONTENT,
      HTTP_NO_CONTENT,
      HTTP_NO_CONTENT,
    ]);
    // A profile without a role shows its own name as the IAM role
    expect(associated.iamRoleName).toBe(instanceProfileName);
    expect(removed.iamInstanceProfileArn).toBeNull();
  });

  it('should give the console output, a screenshot, the rules and the block devices', async () => {
    const { consoleOutput } = await getJson<{ consoleOutput: ConsoleOutput }>(
      `/${instanceId}/console-output`,
    );
    const { screenshot } = await getJson<{ screenshot: { imageData: string } }>(
      `/${instanceId}/screenshot`,
    );
    const { securityGroupRules } = await getJson<{
      securityGroupRules: InstanceSecurityGroupRule[];
    }>(`/${instanceId}/security-group-rules`);
    const { blockDevices } = await getJson<{ blockDevices: InstanceBlockDevice[] }>(
      `/${instanceId}/block-devices`,
    );

    expect(consoleOutput.output).toContain('Linux version');
    expect(Buffer.from(screenshot.imageData, 'base64').subarray(0, 2).toString('hex')).toBe(
      JPEG_MAGIC,
    );
    expect(securityGroupRules.some((rule) => rule.isEgress)).toBe(true);
    expect(blockDevices).toEqual([
      expect.objectContaining({
        volumeId: rootVolumeId,
        sizeGiB: expect.any(Number),
        volumeState: 'in-use',
        deleteOnTermination: true,
      }),
    ]);
  });

  it('should read the AWS/EC2 metrics the emulator publishes for the instance', async () => {
    const readMetrics = async (): Promise<MetricSeries[]> => {
      const endTime = Date.now();
      const query = `startTime=${endTime - HOUR_MS}&endTime=${endTime}&period=${BASIC_MONITORING_PERIOD_SECONDS}`;
      return (await getJson<{ metrics: MetricSeries[] }>(`/${instanceId}/metrics?${query}`))
        .metrics;
    };
    const hasCpuData = (series: MetricSeries[]) =>
      (series.find((metric) => metric.id === 'cpuUtilization')?.points.length ?? 0) > 0;
    const deadline = Date.now() + METRICS_TIMEOUT_MS;
    let metrics = await readMetrics();
    while (!hasCpuData(metrics) && Date.now() < deadline) {
      await sleep(POLL_INTERVAL_MS * 4);
      metrics = await readMetrics();
    }

    // Recorded in docs/screens/ec2-instances.md "Emulator behaviour"
    expect(metrics).toHaveLength(13);
    for (const id of ['cpuUtilization', 'networkIn', 'statusCheckFailed', 'diskReadOps']) {
      expect(metrics.find((metric) => metric.id === id)?.points.length).toBeGreaterThan(0);
    }
  });

  it('should terminate the instance and delete its root volume', async () => {
    const response = await send('/terminate', 'POST', { instanceIds: [instanceId] });
    const terminated = await getDetail();

    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect(terminated.state).toBe('terminated');
    expect(await volumeState(rootVolumeId)).toBeUndefined();
  });
});
