import {
  AllocateHostsCommand,
  DescribeHostsCommand,
  EC2Client,
  type Host,
  ModifyHostsCommand,
  ReleaseHostsCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createDedicatedHostsRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const routes = createDedicatedHostsRoutes(createTestContext());

const HOST_ID = 'h-0000000000000000a';
const OTHER_ID = 'h-0000000000000000b';

const HOST: Host = {
  HostId: HOST_ID,
  State: 'available',
  AvailabilityZone: 'us-east-1a',
  AutoPlacement: 'off',
  HostRecovery: 'on',
  HostMaintenance: 'on',
  OwnerId: '000000000000',
  AllocationTime: new Date('2026-12-01T10:00:00.000Z'),
  HostProperties: { InstanceFamily: 'm5', Cores: 48, Sockets: 2, TotalVCpus: 96 },
  AvailableCapacity: {
    AvailableVCpus: 94,
    AvailableInstanceCapacity: [
      { InstanceType: 'm5.large', AvailableCapacity: 47, TotalCapacity: 48 },
    ],
  },
  Instances: [{ InstanceId: 'i-0a', InstanceType: 'm5.large' }],
  Tags: [{ Key: 'Name', Value: 'licences' }],
};
const ALLOCATE_INPUT = {
  availabilityZone: 'us-east-1a',
  quantity: 2,
  autoPlacement: false,
  hostRecovery: true,
  hostMaintenance: true,
  amdSevSnp: false,
};

beforeEach(() => {
  ec2Mock.reset();
});

describe('EC2 dedicated hosts routes', () => {
  it('should list every page of the hosts', async () => {
    // Arrange
    ec2Mock
      .on(DescribeHostsCommand)
      .resolvesOnce({ Hosts: [HOST], NextToken: 'next' })
      .resolvesOnce({ Hosts: [{ ...HOST, HostId: OTHER_ID }] });

    // Act
    const { status, body } = await callRoutes(routes, '/');

    // Assert
    expect(status).toBe(200);
    expect(body).toMatchObject({ dedicatedHosts: [{ hostId: HOST_ID }, { hostId: OTHER_ID }] });
  });

  it('should answer one host with its capacity and instances', async () => {
    // Arrange
    ec2Mock.on(DescribeHostsCommand).resolves({ Hosts: [HOST] });

    // Act
    const { body } = await callRoutes(routes, `/${HOST_ID}`);

    // Assert
    expect(body).toEqual({
      dedicatedHost: {
        hostId: HOST_ID,
        name: 'licences',
        state: 'available',
        availabilityZone: 'us-east-1a',
        availabilityZoneId: null,
        instanceFamily: 'm5',
        instanceType: null,
        autoPlacement: false,
        hostRecovery: true,
        hostMaintenance: true,
        amdSevSnp: false,
        hostReservationId: null,
        ownerId: '000000000000',
        allocationTime: '2026-12-01T10:00:00.000Z',
        releaseTime: null,
        physicalCores: 48,
        sockets: 2,
        totalVcpus: 96,
        availableVcpus: 94,
        capacity: [{ instanceType: 'm5.large', available: 47, total: 48 }],
        instances: [{ instanceId: 'i-0a', instanceType: 'm5.large' }],
        tags: [{ key: 'Name', value: 'licences' }],
      },
    });
  });

  it('should answer 404 for a host that does not exist', async () => {
    // Arrange
    ec2Mock.on(DescribeHostsCommand).resolves({ Hosts: [HOST] });

    // Act
    const { status, body } = await callRoutes(routes, `/${OTHER_ID}`);

    // Assert
    expect(status).toBe(404);
    expect(body).toMatchObject({
      error: { message: `The Dedicated Host ${OTHER_ID} does not exist.` },
    });
  });

  it('should allocate hosts for one instance type or for a family', async () => {
    // Arrange
    ec2Mock.on(AllocateHostsCommand).resolves({ HostIds: [HOST_ID, OTHER_ID] });

    // Act
    const forType = await callRoutes(routes, '/', 'POST', {
      ...ALLOCATE_INPUT,
      instanceType: 'm6a.large',
      amdSevSnp: true,
      tags: [{ key: 'Name', value: 'licences' }],
    });
    await callRoutes(routes, '/', 'POST', { ...ALLOCATE_INPUT, instanceFamily: 'm5' });

    // Assert
    expect(forType).toEqual({ status: 201, body: { hostIds: [HOST_ID, OTHER_ID] } });
    const [typeCall, familyCall] = ec2Mock.commandCalls(AllocateHostsCommand);
    expect(typeCall?.args[0].input).toEqual({
      InstanceType: 'm6a.large',
      AvailabilityZone: 'us-east-1a',
      Quantity: 2,
      AutoPlacement: 'off',
      HostRecovery: 'on',
      HostMaintenance: 'on',
      CpuOptions: { AmdSevSnp: 'enabled' },
      TagSpecifications: [
        { ResourceType: 'dedicated-host', Tags: [{ Key: 'Name', Value: 'licences' }] },
      ],
    });
    expect(familyCall?.args[0].input).toMatchObject({ InstanceFamily: 'm5' });
    expect(familyCall?.args[0].input.InstanceType).toBeUndefined();
    expect(familyCall?.args[0].input.CpuOptions).toBeUndefined();
  });

  it.each([
    ['both a type and a family', { instanceType: 'm5.large', instanceFamily: 'm5' }],
    ['neither a type nor a family', {}],
    ['no host', { instanceType: 'm5.large', quantity: 0 }],
  ])('should refuse an allocation with %s', async (_case, overrides) => {
    const { status } = await callRoutes(routes, '/', 'POST', { ...ALLOCATE_INPUT, ...overrides });

    expect(status).toBe(400);
    expect(ec2Mock.commandCalls(AllocateHostsCommand)).toHaveLength(0);
  });

  it('should send only the settings that change', async () => {
    // Arrange
    ec2Mock.on(ModifyHostsCommand).resolves({ Successful: [HOST_ID], Unsuccessful: [] });

    // Act
    const { status } = await callRoutes(routes, `/${HOST_ID}`, 'PATCH', {
      autoPlacement: true,
      instanceType: 'm5.xlarge',
    });

    // Assert
    expect(status).toBe(204);
    expect(ec2Mock.commandCalls(ModifyHostsCommand)[0]?.args[0].input).toEqual({
      HostIds: [HOST_ID],
      AutoPlacement: 'on',
      InstanceType: 'm5.xlarge',
    });
  });

  it('should refuse a change of nothing', async () => {
    const { status } = await callRoutes(routes, `/${HOST_ID}`, 'PATCH', {});

    expect(status).toBe(400);
  });

  it('should answer the failure that EC2 lists in a successful response', async () => {
    // Arrange
    const failure = (code: string, message: string) => ({
      Unsuccessful: [{ ResourceId: HOST_ID, Error: { Code: code, Message: message } }],
    });
    ec2Mock
      .on(ModifyHostsCommand)
      .resolves(failure('Client.InvalidParameterValue', 'Another family'));
    ec2Mock
      .on(ReleaseHostsCommand)
      .resolves(failure('Client.InvalidHost.Occupied', 'It still has instances'));

    // Act
    const modified = await callRoutes(routes, `/${HOST_ID}`, 'PATCH', { instanceFamily: 'c5' });
    const released = await callRoutes(routes, `/${HOST_ID}`, 'DELETE');

    // Assert
    expect(modified).toMatchObject({
      status: 400,
      body: { error: { code: 'InvalidParameterValue', message: 'Another family' } },
    });
    expect(released).toMatchObject({
      status: 400,
      body: { error: { code: 'InvalidHost.Occupied', message: 'It still has instances' } },
    });
  });

  it('should release a host', async () => {
    // Arrange
    ec2Mock.on(ReleaseHostsCommand).resolves({ Successful: [HOST_ID] });

    // Act
    const { status } = await callRoutes(routes, `/${HOST_ID}`, 'DELETE');

    // Assert
    expect(status).toBe(204);
    expect(ec2Mock.commandCalls(ReleaseHostsCommand)[0]?.args[0].input).toEqual({
      HostIds: [HOST_ID],
    });
  });
});
