import {
  CreateSecurityGroupCommand,
  DeleteSecurityGroupCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../../config.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import type { Ec2Tag } from './ec2-mappers.js';
import type { InstanceTypeList } from './instance-types/instance-types-service.js';
import type {
  AvailabilityZoneSummary,
  SecurityGroupOption,
  SubnetSummary,
  VpcSummary,
} from './network/network-service.js';

const NAME_PREFIX = 'lc-ec2-lead';
const HTTP_NO_CONTENT = 204;

const app = liveApp();
const createdGroupIds: string[] = [];

// The tags test needs a resource; a security group is the cheapest one to create and delete
const config = loadConfig();
const getSeedClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'ec2-live-seed',
  (baseConfig) => new EC2Client(baseConfig),
);

async function getJson<Body>(path: string): Promise<Body> {
  const response = await app.request(path);
  expect(response.status).toBe(200);
  return (await response.json()) as Body;
}

function putTags(resourceId: string, tags: Ec2Tag[]) {
  return app.request(`/api/ec2/tags/${resourceId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tags }),
  });
}

async function findDefaultVpc(): Promise<VpcSummary> {
  const { vpcs } = await getJson<{ vpcs: VpcSummary[] }>('/api/ec2/network/vpcs');
  const defaultVpc = vpcs.find((vpc) => vpc.isDefault);
  if (!defaultVpc) throw new Error('The emulator has no default VPC.');
  return defaultVpc;
}

afterAll(async () => {
  for (const groupId of createdGroupIds) {
    await getSeedClient().send(new DeleteSecurityGroupCommand({ GroupId: groupId }));
  }
});

describeLive('EC2 shared endpoints against the emulator', () => {
  it('should list the default VPC with a subnet in every zone and its default group', async () => {
    const defaultVpc = await findDefaultVpc();
    const { subnets } = await getJson<{ subnets: SubnetSummary[] }>(
      `/api/ec2/network/subnets?vpcId=${defaultVpc.vpcId}`,
    );
    const { availabilityZones } = await getJson<{ availabilityZones: AvailabilityZoneSummary[] }>(
      '/api/ec2/network/availability-zones',
    );
    const { securityGroups } = await getJson<{ securityGroups: SecurityGroupOption[] }>(
      `/api/ec2/network/security-groups?vpcId=${defaultVpc.vpcId}`,
    );

    expect(availabilityZones.length).toBeGreaterThan(0);
    const zonesWithDefaultSubnet = subnets
      .filter((subnet) => subnet.defaultForAz)
      .map((subnet) => subnet.availabilityZone);
    expect(zonesWithDefaultSubnet).toEqual(availabilityZones.map((zone) => zone.zoneName));
    expect(subnets.every((subnet) => subnet.vpcId === defaultVpc.vpcId)).toBe(true);
    expect(securityGroups).toContainEqual(
      expect.objectContaining({ groupName: 'default', vpcId: defaultVpc.vpcId }),
    );
  });

  it('should replace the tags of a resource and read them back', async () => {
    const defaultVpc = await findDefaultVpc();
    const created = await getSeedClient().send(
      new CreateSecurityGroupCommand({
        GroupName: uniqueName(NAME_PREFIX),
        Description: 'Playground live test',
        VpcId: defaultVpc.vpcId,
      }),
    );
    const groupId = created.GroupId ?? '';
    createdGroupIds.push(groupId);

    const first = await putTags(groupId, [
      { key: 'Name', value: 'web' },
      { key: 'stage', value: 'dev' },
    ]);
    const second = await putTags(groupId, [
      { key: 'Name', value: 'api' },
      { key: 'owner', value: '' },
    ]);
    const { tags } = await getJson<{ tags: Ec2Tag[] }>(`/api/ec2/tags/${groupId}`);

    expect(first.status).toBe(HTTP_NO_CONTENT);
    expect(second.status).toBe(HTTP_NO_CONTENT);
    expect([...tags].sort((a, b) => a.key.localeCompare(b.key))).toEqual([
      { key: 'Name', value: 'api' },
      { key: 'owner', value: '' },
    ]);
  });

  it('should list every offered instance type, enriched from the catalog where it can', async () => {
    const { instanceTypes, counts } = await getJson<InstanceTypeList>('/api/ec2/instance-types');

    // Recorded in docs/screens/ec2.md "Instance type catalog"
    console.info(`instance types: ${JSON.stringify(counts)}`);
    expect(instanceTypes).toHaveLength(counts.offered);
    expect(counts.fromCatalog + counts.fromEmulator).toBe(counts.offered);
    const micro = instanceTypes.find((type) => type.instanceType === 't3.micro');
    expect(micro).toMatchObject({ source: 'catalog', vcpus: 2, memoryGiB: 1 });
    expect(micro?.onDemandPricing.linux).toMatch(/USD per Hour$/);
    // Offerings differ per zone: only the types of the first generations are missing in one
    expect(micro?.availabilityZones).toContain('us-east-1f');
    const oldType = instanceTypes.find((type) => type.instanceType === 't1.micro');
    expect(oldType?.availabilityZones).toEqual([
      'us-east-1a',
      'us-east-1b',
      'us-east-1c',
      'us-east-1d',
      'us-east-1e',
    ]);
  });

  it('should find the instance types with the wanted attributes', async () => {
    const search = async (body: object) => {
      const response = await liveApp().request('/api/ec2/instance-types/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      expect(response.status).toBe(200);
      return ((await response.json()) as { instanceTypes: string[] }).instanceTypes;
    };

    const found = await search({
      architecture: 'x86_64',
      cpuManufacturer: 'intel',
      vcpus: { min: 2, max: 2 },
      memoryGiB: { min: 4, max: 4 },
    });
    const withStorage = await search({ storageGb: { min: 100, max: 200 } });
    const none = await search({ vcpus: { min: 100000 } });

    const { instanceTypes } = await getJson<InstanceTypeList>('/api/ec2/instance-types');
    const byName = new Map(instanceTypes.map((type) => [type.instanceType, type]));
    expect(found).toContain('t3.medium');
    expect(found.map((name) => byName.get(name))).toEqual(
      found.map(() => expect.objectContaining({ vcpus: 2, memoryGiB: 4, currentGeneration: true })),
    );
    expect(withStorage.length).toBeGreaterThan(0);
    for (const name of withStorage) expect(byName.get(name)?.storageGb).toBeGreaterThan(0);
    expect(none).toEqual([]);
  });

  it('should report an instance count for the dashboard', async () => {
    const { services } = await getJson<{
      services: Array<{ id: string; resourceCount: number | null }>;
    }>('/api/services');

    const ec2 = services.find((service) => service.id === 'ec2');
    expect(typeof ec2?.resourceCount).toBe('number');
  });
});
