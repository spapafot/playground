import {
  CreateNetworkInterfaceCommand,
  CreateSubnetCommand,
  CreateVpcCommand,
  DeleteLaunchTemplateCommand,
  DeleteNetworkInterfaceCommand,
  DeleteSecurityGroupCommand,
  DeleteSubnetCommand,
  DeleteVpcCommand,
  DescribeImagesCommand,
  DescribeNetworkInterfacesCommand,
  DescribeSecurityGroupRulesCommand,
  DescribeSecurityGroupsCommand,
  DescribeVolumesCommand,
  EC2Client,
  type Volume,
} from '@aws-sdk/client-ec2';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { InstanceDetail } from '../instances/instances-service.js';
import type { LaunchTemplateData } from '../launch-templates/launch-settings.js';
import type { LaunchTemplateSummary } from '../launch-templates/launch-templates-service.js';
import type { SubnetSummary, VpcSummary } from '../network/network-service.js';
import type { LaunchPreview, LaunchResult } from './launch-service.js';

const NAME_PREFIX = 'lc-ec2-launch';
const HTTP_OK = 200;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
// t3.micro is offered in us-east-1a and us-east-1b only
const INSTANCE_TYPE = 't3.micro';
const OFFERING_ZONES = ['us-east-1a', 'us-east-1b'];
// The zone of the default VPC that does not offer t3.micro (us-east-1c up to release 1.0.553)
/** A type of the first generation, which one zone does not offer. */
const OLD_INSTANCE_TYPE = 't1.micro';
const NOT_OFFERING_ZONE = 'us-east-1f';
const STATE_TIMEOUT_MS = 10_000;
const POLL_INTERVAL_MS = 250;

const app = liveApp();
const config = loadConfig();
const getSeedClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'ec2-launch-live',
  (base) => new EC2Client(base),
);
const launchedInstanceIds = new Set<string>();
const createdGroupIds = new Set<string>();
const createdTemplateIds = new Set<string>();
let imageId = '';
let vpcId = '';
let subnets: SubnetSummary[] = [];

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function send(path: string, method: string, body?: unknown) {
  return app.request(`/api/ec2${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function launch(body: object): Promise<LaunchResult> {
  const response = await send('/launch', 'POST', body);
  const json = (await response.json()) as { launch: LaunchResult };
  expect(response.status).toBe(HTTP_CREATED);
  for (const instanceId of json.launch.instanceIds) launchedInstanceIds.add(instanceId);
  if (json.launch.securityGroupId) createdGroupIds.add(json.launch.securityGroupId);
  return json.launch;
}

async function createTemplate(data: object): Promise<string> {
  const response = await send('/launch-templates', 'POST', {
    launchTemplateName: uniqueName(NAME_PREFIX),
    data,
  });
  const { launchTemplate } = (await response.json()) as { launchTemplate: LaunchTemplateSummary };
  createdTemplateIds.add(launchTemplate.launchTemplateId);
  return launchTemplate.launchTemplateId;
}

async function waitForRunning(instanceId: string): Promise<InstanceDetail> {
  const deadline = Date.now() + STATE_TIMEOUT_MS;
  for (;;) {
    const response = await send(`/instances/${instanceId}`, 'GET');
    const { instance } = (await response.json()) as { instance: InstanceDetail };
    if (instance.state === 'running' || Date.now() > deadline) return instance;
    await sleep(POLL_INTERVAL_MS);
  }
}

/** The volumes attached to an instance, smallest first; they show shortly after the launch. */
async function volumesOf(instanceId: string): Promise<Volume[]> {
  const response = await getSeedClient().send(
    new DescribeVolumesCommand({
      Filters: [{ Name: 'attachment.instance-id', Values: [instanceId] }],
    }),
  );
  return (response.Volumes ?? []).sort((a, b) => (a.Size ?? 0) - (b.Size ?? 0));
}

/** The instances endpoint terminates, waits and deletes the root volumes the emulator keeps. */
async function terminate(instanceIds: readonly string[]): Promise<void> {
  if (instanceIds.length === 0) return;
  const response = await send('/instances/terminate', 'POST', { instanceIds });
  expect(response.status).toBe(HTTP_NO_CONTENT);
  for (const instanceId of instanceIds) launchedInstanceIds.delete(instanceId);
}

async function deleteGroup(groupId: string): Promise<void> {
  await getSeedClient().send(new DeleteSecurityGroupCommand({ GroupId: groupId }));
  createdGroupIds.delete(groupId);
}

async function findGroupId(groupName: string): Promise<string | undefined> {
  const response = await getSeedClient().send(
    new DescribeSecurityGroupsCommand({ Filters: [{ Name: 'group-name', Values: [groupName] }] }),
  );
  return response.SecurityGroups?.[0]?.GroupId;
}

beforeAll(async () => {
  const images = await getSeedClient().send(
    new DescribeImagesCommand({
      Owners: ['amazon'],
      Filters: [
        { Name: 'name', Values: ['al2023-ami-2023*'] },
        { Name: 'architecture', Values: ['x86_64'] },
      ],
    }),
  );
  imageId = images.Images?.[0]?.ImageId ?? '';
  const vpcs = (await (await send('/network/vpcs', 'GET')).json()) as { vpcs: VpcSummary[] };
  vpcId = vpcs.vpcs.find((vpc) => vpc.isDefault)?.vpcId ?? '';
  subnets = (
    (await (await send(`/network/subnets?vpcId=${vpcId}`, 'GET')).json()) as {
      subnets: SubnetSummary[];
    }
  ).subnets;
});

afterAll(async () => {
  await terminate([...launchedInstanceIds]).catch(() => undefined);
  for (const groupId of createdGroupIds) {
    await getSeedClient()
      .send(new DeleteSecurityGroupCommand({ GroupId: groupId }))
      .catch(() => undefined);
  }
  for (const launchTemplateId of createdTemplateIds) {
    await getSeedClient()
      .send(new DeleteLaunchTemplateCommand({ LaunchTemplateId: launchTemplateId }))
      .catch(() => undefined);
  }
});

describeLive('EC2 launch against the emulator', () => {
  it('should launch with a new group, no preference subnet and tags on every resource', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);
    const groupName = uniqueName(`${NAME_PREFIX}-wizard`);

    // Act
    const result = await launch({
      count: 1,
      settings: {
        imageId,
        instanceType: INSTANCE_TYPE,
        associatePublicIpAddress: false,
        rootVolume: { deviceName: '/dev/xvda', sizeGiB: 10, volumeType: 'gp3', encrypted: true },
        additionalVolumes: [
          { deviceName: '/dev/sdf', sizeGiB: 5, volumeType: 'gp2', deleteOnTermination: true },
        ],
        tagSpecifications: [
          { resourceType: 'instance', tags: [{ key: 'Name', value: name }] },
          { resourceType: 'volume', tags: [{ key: 'Name', value: `${name}-root` }] },
          { resourceType: 'network-interface', tags: [{ key: 'team', value: 'live' }] },
        ],
        metadataOptions: { httpTokens: 'required', httpPutResponseHopLimit: 2 },
        terminationProtection: false,
      },
      pickSubnet: { vpcId },
      createSecurityGroup: {
        groupName,
        description: `${groupName} created by a live test`,
        vpcId,
        ingress: [
          { port: 22, cidr: '0.0.0.0/0' },
          { port: 80, cidr: '0.0.0.0/0' },
        ],
      },
    });

    // Assert
    expect(result.steps.map((step) => [step.name, step.status])).toEqual([
      ['Initializing requests', 'succeeded'],
      ['Creating security groups', 'succeeded'],
      ['Creating security group rules', 'succeeded'],
      ['Launch initiation', 'succeeded'],
    ]);
    const instanceId = result.instanceIds[0] ?? '';
    const instance = await waitForRunning(instanceId);
    expect(instance).toMatchObject({
      state: 'running',
      name,
      instanceType: INSTANCE_TYPE,
      publicIpAddress: null,
      securityGroups: [{ groupId: result.securityGroupId, groupName }],
    });
    expect(OFFERING_ZONES).toContain(instance.availabilityZone);
    const rules = await getSeedClient().send(
      new DescribeSecurityGroupRulesCommand({
        Filters: [{ Name: 'group-id', Values: [result.securityGroupId ?? ''] }],
      }),
    );
    const ingressPorts = (rules.SecurityGroupRules ?? [])
      .filter((rule) => !rule.IsEgress)
      .map((rule) => rule.FromPort)
      .sort((a, b) => (a ?? 0) - (b ?? 0));
    expect(ingressPorts).toEqual([22, 80]);
    const volumes = await volumesOf(instanceId);
    const volumeTags = [{ Key: 'Name', Value: `${name}-root` }];
    expect(volumes).toMatchObject([
      { Size: 5, VolumeType: 'gp2', Encrypted: false, Tags: volumeTags },
      { Size: 10, VolumeType: 'gp3', Encrypted: true, Tags: volumeTags },
    ]);
    const interfaces = await getSeedClient().send(
      new DescribeNetworkInterfacesCommand({
        Filters: [{ Name: 'attachment.instance-id', Values: [instanceId] }],
      }),
    );
    expect(interfaces.NetworkInterfaces?.[0]?.TagSet).toEqual([{ Key: 'team', Value: 'live' }]);

    await terminate(result.instanceIds);
    await deleteGroup(result.securityGroupId ?? '');
  });

  it('should launch from a template with an override and the template volume tags', async () => {
    // Arrange
    const launchTemplateId = await createTemplate({
      imageId,
      instanceType: INSTANCE_TYPE,
      availabilityZone: 'us-east-1b',
      additionalVolumes: [{ deviceName: '/dev/sdf', sizeGiB: 5, volumeType: 'gp3' }],
      tagSpecifications: [
        { resourceType: 'instance', tags: [{ key: 'Name', value: uniqueName(NAME_PREFIX) }] },
        { resourceType: 'volume', tags: [{ key: 'backup', value: 'daily' }] },
      ],
    });

    // Act
    const result = await launch({
      count: 1,
      source: { launchTemplateId, version: '$Default', settings: {} },
      settings: { instanceType: 't3.small' },
    });

    // Assert
    const instanceId = result.instanceIds[0] ?? '';
    const instance = await waitForRunning(instanceId);
    expect(instance).toMatchObject({ instanceType: 't3.small', availabilityZone: 'us-east-1b' });
    const volumes = await volumesOf(instanceId);
    expect(volumes).toHaveLength(2);
    for (const volume of volumes) {
      expect(volume.Tags).toEqual([{ Key: 'backup', Value: 'daily' }]);
    }

    await terminate(result.instanceIds);
  });

  it('should launch from a template made of the settings of an instance', async () => {
    // Arrange
    const source = await launch({
      count: 1,
      settings: {
        imageId,
        instanceType: INSTANCE_TYPE,
        cpuCredits: 'standard',
        additionalVolumes: [
          { deviceName: '/dev/sdf', sizeGiB: 3, volumeType: 'gp2', deleteOnTermination: true },
        ],
      },
      pickSubnet: { vpcId },
    });
    const instance = await waitForRunning(source.instanceIds[0] ?? '');

    // Act
    const response = await send(`/launch-templates/instance-data/${instance.instanceId}`, 'GET');
    const { data } = (await response.json()) as { data: LaunchTemplateData };
    const launchTemplateId = await createTemplate({
      imageId: data.imageId,
      instanceType: data.instanceType,
      subnetId: data.subnetId,
      securityGroupIds: data.securityGroupIds,
      cpuCredits: data.creditSpecification,
    });
    const copy = await launch({
      count: 1,
      source: { launchTemplateId, version: '1', settings: {} },
      settings: {},
    });

    // Assert
    expect(response.status).toBe(HTTP_OK);
    expect(data.networkInterfaces[0]).toMatchObject({
      networkInterfaceId: null,
      privateIpAddress: null,
    });
    expect(data.blockDevices.map((device) => device.deviceName)).toContain('/dev/sdf');
    const launched = await waitForRunning(copy.instanceIds[0] ?? '');
    expect(launched.subnetId).toBe(instance.subnetId);
    expect(launched.cpuCredits).toBe('standard');
    await terminate([...source.instanceIds, ...copy.instanceIds]);
  });

  it('should launch with the settings of Advanced details', async () => {
    // Act
    const result = await launch({
      count: 1,
      settings: {
        imageId,
        // Offers the nested virtualization and bandwidth settings that t3.micro lacks
        instanceType: 'c8i.large',
        tagSpecifications: [
          { resourceType: 'instance', tags: [{ key: 'Name', value: uniqueName(NAME_PREFIX) }] },
        ],
        hostnameOptions: {
          hostnameType: 'resource-name',
          resourceNameDnsARecord: true,
          resourceNameDnsAaaaRecord: false,
        },
        autoRecovery: 'disabled',
        stopProtection: true,
        ebsOptimized: true,
        bandwidthWeighting: 'vpc-1',
        spot: { maxPrice: '1', requestType: 'one-time', interruptionBehavior: 'terminate' },
        nitroEnclave: true,
        cpuOptions: { coreCount: 1, threadsPerCore: 1, nestedVirtualization: 'enabled' },
        metadataOptions: { httpProtocolIpv6: 'enabled' },
      },
      pickSubnet: { vpcId },
    });

    // Assert
    expect(await waitForRunning(result.instanceIds[0] ?? '')).toMatchObject({
      hostnameType: 'resource-name',
      resourceNameDnsARecord: true,
      resourceNameDnsAaaaRecord: false,
      autoRecovery: 'disabled',
      stopProtection: true,
      ebsOptimized: true,
      bandwidthWeighting: 'vpc-1',
      lifecycle: 'spot',
      spotInstanceRequestId: expect.stringMatching(/^sir-/),
      enclaveEnabled: true,
      vcpus: 1,
      metadataOptions: { httpProtocolIpv6: 'enabled' },
    });
    await terminate(result.instanceIds);
  });

  it('should launch into the Capacity Reservation it names', async () => {
    // Arrange
    // Not the first zone, which "No preference" takes when nothing asks for another one
    const availabilityZone = 'us-east-1b';
    const created = await send('/capacity-reservations', 'POST', {
      instanceType: 't3.micro',
      platform: 'Linux/UNIX',
      availabilityZone,
      tenancy: 'default',
      instanceCount: 1,
      instanceMatchCriteria: 'targeted',
      tags: [],
    });
    const { capacityReservation } = (await created.json()) as {
      capacityReservation: { capacityReservationId: string };
    };
    const { capacityReservationId } = capacityReservation;

    // Act
    const result = await launch({
      count: 1,
      settings: {
        imageId,
        instanceType: 't3.micro',
        capacityReservation: { capacityReservationId },
      },
      pickSubnet: { vpcId, availabilityZone },
    });
    const instance = await waitForRunning(result.instanceIds[0] ?? '');
    await terminate(result.instanceIds);
    await send(`/capacity-reservations/${capacityReservationId}/cancel`, 'POST', {});

    // Assert
    expect(instance).toMatchObject({
      capacityReservationId,
      capacityReservationTargetId: capacityReservationId,
      availabilityZone,
    });
  });

  it('should launch onto the Dedicated Host it names, also from a template', async () => {
    // Arrange
    const availabilityZone = 'us-east-1b';
    const allocated = await send('/dedicated-hosts', 'POST', {
      instanceType: INSTANCE_TYPE,
      availabilityZone,
      quantity: 1,
      autoPlacement: false,
      hostRecovery: false,
      hostMaintenance: true,
      amdSevSnp: false,
      tags: [],
    });
    const [hostId = ''] = ((await allocated.json()) as { hostIds: string[] }).hostIds;
    const placement = { tenancy: 'host', hostId };
    const pickSubnet = { vpcId, availabilityZone, instanceType: INSTANCE_TYPE };
    const templateId = await createTemplate({
      imageId,
      instanceType: INSTANCE_TYPE,
      ...placement,
    });

    // Act
    const direct = await launch({
      count: 1,
      settings: { imageId, instanceType: INSTANCE_TYPE, ...placement },
      pickSubnet,
    });
    const fromTemplate = await launch({
      count: 1,
      settings: {},
      source: { launchTemplateId: templateId, version: '1', settings: {} },
      pickSubnet,
    });
    const instanceIds = [...direct.instanceIds, ...fromTemplate.instanceIds];
    const instances = await Promise.all(instanceIds.map(waitForRunning));
    const host = await send(`/dedicated-hosts/${hostId}`, 'GET');
    await terminate(instanceIds);

    // Assert
    for (const instance of instances) {
      expect(instance).toMatchObject({ ...placement, availabilityZone });
    }
    const { dedicatedHost } = (await host.json()) as {
      dedicatedHost: { instances: Array<{ instanceId: string }> };
    };
    expect(dedicatedHost.instances.map((item) => item.instanceId).sort()).toEqual(
      [...instanceIds].sort(),
    );
    expect((await send(`/dedicated-hosts/${hostId}`, 'DELETE')).status).toBe(HTTP_NO_CONTENT);
  });

  it('should launch with two network interfaces set up as asked', async () => {
    // Act
    const result = await launch({
      count: 1,
      settings: {
        imageId,
        // Offers ENA Express, which most types lack
        instanceType: 'c6i.32xlarge',
        tagSpecifications: [
          { resourceType: 'instance', tags: [{ key: 'Name', value: uniqueName(NAME_PREFIX) }] },
        ],
        primaryInterface: {
          description: 'first',
          secondaryPrivateIpAddressCount: 2,
          enaExpress: true,
          enaExpressUdp: false,
          enaQueueCount: 4,
        },
        additionalInterfaces: [{ description: 'second', interfaceType: 'efa' }],
      },
      pickSubnet: { vpcId },
    });

    // Assert
    const instance = await waitForRunning(result.instanceIds[0] ?? '');
    const [first, second] = [...instance.networkInterfaces].sort(
      (a, b) => (a.deviceIndex ?? 0) - (b.deviceIndex ?? 0),
    );
    expect(first).toMatchObject({
      deviceIndex: 0,
      description: 'first',
      interfaceType: 'interface',
    });
    expect(first?.secondaryPrivateIpAddresses).toHaveLength(2);
    const settings = await send(`/network-interfaces/${first?.networkInterfaceId}`, 'GET');
    expect(await settings.json()).toMatchObject({
      networkInterface: { attachment: { enaExpress: true, enaQueueCount: 4 } },
    });
    expect(second).toMatchObject({
      deviceIndex: 1,
      description: 'second',
      interfaceType: 'efa',
      subnetId: first?.subnetId,
    });
    await terminate(result.instanceIds);
  });

  it('should launch next to an existing first interface of another VPC', async () => {
    // Arrange
    const client = getSeedClient();
    const { Vpc: vpc } = await client.send(new CreateVpcCommand({ CidrBlock: '10.61.0.0/16' }));
    const { Subnet: subnet } = await client.send(
      new CreateSubnetCommand({
        VpcId: vpc?.VpcId,
        CidrBlock: '10.61.1.0/24',
        AvailabilityZone: OFFERING_ZONES[0],
      }),
    );
    const { NetworkInterface: existing } = await client.send(
      new CreateNetworkInterfaceCommand({ SubnetId: subnet?.SubnetId }),
    );

    try {
      // Act
      const result = await launch({
        count: 1,
        settings: {
          imageId,
          instanceType: INSTANCE_TYPE,
          tagSpecifications: [
            { resourceType: 'instance', tags: [{ key: 'Name', value: uniqueName(NAME_PREFIX) }] },
          ],
          primaryInterface: { networkInterfaceId: existing?.NetworkInterfaceId },
          additionalInterfaces: [{ subnetId: subnet?.SubnetId, deleteOnTermination: true }],
        },
      });

      // Assert
      const instance = await waitForRunning(result.instanceIds[0] ?? '');
      expect(instance).toMatchObject({ vpcId: vpc?.VpcId, subnetId: subnet?.SubnetId });
      const interfaces = [...instance.networkInterfaces].sort(
        (a, b) => (a.deviceIndex ?? 0) - (b.deviceIndex ?? 0),
      );
      expect(interfaces).toMatchObject([
        { networkInterfaceId: existing?.NetworkInterfaceId },
        // Without groups of its own, it gets the default group of the VPC
        { subnetId: subnet?.SubnetId, securityGroups: [{ groupName: 'default' }] },
      ]);
      await terminate(result.instanceIds);
    } finally {
      await client.send(
        new DeleteNetworkInterfaceCommand({ NetworkInterfaceId: existing?.NetworkInterfaceId }),
      );
      await client.send(new DeleteSubnetCommand({ SubnetId: subnet?.SubnetId }));
      await client.send(new DeleteVpcCommand({ VpcId: vpc?.VpcId }));
    }
  });

  it('should put a new security group on the interface of the launch template', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);
    const launchTemplateId = await createTemplate({
      imageId,
      instanceType: INSTANCE_TYPE,
      associatePublicIpAddress: false,
    });

    // Act
    const settings = { primaryInterface: { sourceIndex: 0 }, associatePublicIpAddress: false };
    const result = await launch({
      count: 1,
      settings,
      source: { launchTemplateId, version: '1', settings },
      pickSubnet: { vpcId, instanceType: INSTANCE_TYPE },
      createSecurityGroup: { groupName: name, description: name, vpcId, ingress: [] },
    });

    // Assert
    const instance = await waitForRunning(result.instanceIds[0] ?? '');
    expect(instance.securityGroups.map((group) => group.groupId)).toEqual([result.securityGroupId]);
    expect(instance.publicIpAddress).toBeNull();
    await terminate(result.instanceIds);
  });

  it('should launch a burstable instance with the chosen CPU credits', async () => {
    // Act
    const result = await launch({
      count: 1,
      settings: { imageId, instanceType: INSTANCE_TYPE, cpuCredits: 'standard' },
      pickSubnet: { vpcId },
    });

    // Assert
    expect((await waitForRunning(result.instanceIds[0] ?? '')).cpuCredits).toBe('standard');
    await terminate(result.instanceIds);
  });

  it('should refuse a subnet whose zone does not offer the type and create no group', async () => {
    // Arrange
    const subnet = subnets.find((item) => item.availabilityZone === NOT_OFFERING_ZONE);
    const groupName = uniqueName(`${NAME_PREFIX}-wizard`);

    // Act
    const response = await send('/launch', 'POST', {
      count: 1,
      settings: { imageId, instanceType: OLD_INSTANCE_TYPE, subnetId: subnet?.subnetId },
      createSecurityGroup: { groupName, description: 'never created', vpcId, ingress: [] },
    });

    // Assert
    expect(response.status).toBe(HTTP_BAD_REQUEST);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe('Unsupported');
    expect(await findGroupId(groupName)).toBeUndefined();
  });

  it('should preview the requests without creating anything', async () => {
    // Act
    const response = await send('/launch/preview', 'POST', {
      count: 1,
      settings: { imageId, instanceType: INSTANCE_TYPE },
      pickSubnet: { vpcId },
    });

    // Assert
    expect(response.status).toBe(HTTP_OK);
    const { preview } = (await response.json()) as { preview: LaunchPreview };
    const pickedZone = subnets.find(
      (subnet) => subnet.subnetId === preview.runInstances.SubnetId,
    )?.availabilityZone;
    expect(OFFERING_ZONES).toContain(pickedZone);
    expect(preview.createSecurityGroup).toBeNull();
  });
});
