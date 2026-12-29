import {
  AssignIpv6AddressesCommand,
  AssignPrivateIpAddressesCommand,
  AssociateAddressCommand,
  AttachNetworkInterfaceCommand,
  CreateNetworkInterfaceCommand,
  DeleteNetworkInterfaceCommand,
  DescribeAddressesCommand,
  DescribeInstancesCommand,
  DescribeNetworkInterfacesCommand,
  DetachNetworkInterfaceCommand,
  DisassociateAddressCommand,
  EC2Client,
  EC2ServiceException,
  ModifyInstanceAttributeCommand,
  ModifyNetworkInterfaceAttributeCommand,
  UnassignIpv6AddressesCommand,
  UnassignPrivateIpAddressesCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createNetworkInterfacesRoutes } from './routes.js';

const NETWORK_INTERFACE_ID = 'eni-0000000000000000a';
const INSTANCE_ID = 'i-0000000000000000a';
const SUBNET_ID = 'subnet-0000000000000000a';
const GROUP_ID = 'sg-0000000000000000a';
const ATTACHMENT_ID = 'eni-attach-0000000000000000a';
const ATTACHMENT = { AttachmentId: ATTACHMENT_ID, InstanceId: INSTANCE_ID };

const ec2Mock = mockClient(EC2Client);
const routes = createNetworkInterfacesRoutes(createTestContext());

beforeEach(() => {
  ec2Mock.reset();
});

describe('EC2 network interfaces routes', () => {
  describe('GET /:networkInterfaceId', () => {
    it('should map the attachment, addresses and groups', async () => {
      // Arrange
      ec2Mock.on(DescribeNetworkInterfacesCommand).resolves({
        NetworkInterfaces: [
          {
            NetworkInterfaceId: NETWORK_INTERFACE_ID,
            Description: 'web',
            InterfaceType: 'interface',
            Status: 'in-use',
            SubnetId: SUBNET_ID,
            VpcId: 'vpc-00000000000000001',
            AvailabilityZone: 'us-east-1a',
            Groups: [{ GroupId: GROUP_ID, GroupName: 'default' }],
            Attachment: {
              AttachmentId: ATTACHMENT_ID,
              InstanceId: INSTANCE_ID,
              DeviceIndex: 1,
              Status: 'attached',
              DeleteOnTermination: false,
            },
            PrivateIpAddress: '172.31.0.5',
            PrivateIpAddresses: [
              { PrivateIpAddress: '172.31.0.5', Primary: true },
              { PrivateIpAddress: '172.31.0.6', Primary: false },
            ],
            Association: {
              PublicIp: '54.0.0.10',
              AllocationId: 'eipalloc-0a',
              AssociationId: 'eipassoc-0a',
            },
            SourceDestCheck: false,
            TagSet: [{ Key: 'Name', Value: 'web eni' }],
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${NETWORK_INTERFACE_ID}`);

      // Assert
      expect(response.body).toMatchObject({
        networkInterface: {
          name: 'web eni',
          groups: [{ groupId: GROUP_ID, groupName: 'default' }],
          attachment: { attachmentId: ATTACHMENT_ID, instanceId: INSTANCE_ID, deviceIndex: 1 },
          secondaryPrivateIpAddresses: ['172.31.0.6'],
          publicIp: '54.0.0.10',
          allocationId: 'eipalloc-0a',
          associationId: 'eipassoc-0a',
          sourceDestCheck: false,
        },
      });
    });
  });

  describe('GET /instance-options', () => {
    it('should list live instances with the addresses of their primary interface', async () => {
      // Arrange
      ec2Mock.on(DescribeInstancesCommand).resolves({
        Reservations: [
          {
            Instances: [
              {
                InstanceId: INSTANCE_ID,
                State: { Name: 'running' },
                InstanceType: 't3.micro',
                Placement: { AvailabilityZone: 'us-east-1a' },
                Tags: [{ Key: 'Name', Value: 'web' }],
                NetworkInterfaces: [
                  {
                    Attachment: { DeviceIndex: 0 },
                    PrivateIpAddresses: [
                      { PrivateIpAddress: '172.31.0.9', Primary: false },
                      { PrivateIpAddress: '172.31.0.5', Primary: true },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/instance-options');

      // Assert
      expect(response.body).toEqual({
        instances: [
          {
            instanceId: INSTANCE_ID,
            name: 'web',
            state: 'running',
            instanceType: 't3.micro',
            availabilityZone: 'us-east-1a',
            vpcId: null,
            privateIpAddresses: ['172.31.0.5', '172.31.0.9'],
          },
        ],
      });
      expect(ec2Mock.commandCalls(DescribeInstancesCommand)[0]?.args[0].input.Filters).toEqual([
        { Name: 'instance-state-name', Values: ['pending', 'running', 'stopping', 'stopped'] },
      ]);
    });
  });

  describe('POST /', () => {
    it('should leave out the interface type for ENA and send the chosen groups', async () => {
      // Arrange
      ec2Mock
        .on(CreateNetworkInterfaceCommand)
        .resolves({ NetworkInterface: { NetworkInterfaceId: NETWORK_INTERFACE_ID } });

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        subnetId: SUBNET_ID,
        description: 'web',
        interfaceType: 'interface',
        privateIpAddress: '172.31.0.10',
        groupIds: [GROUP_ID],
      });

      // Assert
      expect(response).toEqual({
        status: 201,
        body: { networkInterface: { networkInterfaceId: NETWORK_INTERFACE_ID } },
      });
      expect(ec2Mock.commandCalls(CreateNetworkInterfaceCommand)[0]?.args[0].input).toEqual({
        SubnetId: SUBNET_ID,
        Description: 'web',
        PrivateIpAddress: '172.31.0.10',
        Groups: [GROUP_ID],
      });
    });

    it.each([
      [{ count: 2 }, { Ipv6AddressCount: 2 }],
      [
        { addresses: ['2001:db8::a', '2001:db8::b'] },
        { Ipv6Addresses: [{ Ipv6Address: '2001:db8::a' }, { Ipv6Address: '2001:db8::b' }] },
      ],
    ])('should send the IPv6 addresses %j with the create call', async (ipv6Addresses, sent) => {
      // Arrange
      ec2Mock
        .on(CreateNetworkInterfaceCommand)
        .resolves({ NetworkInterface: { NetworkInterfaceId: NETWORK_INTERFACE_ID } });

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        subnetId: SUBNET_ID,
        ipv6Addresses,
      });

      // Assert
      expect(response.status).toBe(201);
      expect(ec2Mock.commandCalls(CreateNetworkInterfaceCommand)[0]?.args[0].input).toEqual({
        SubnetId: SUBNET_ID,
        ...sent,
      });
    });

    it('should delete the new interface when its idle timeouts are refused', async () => {
      // Arrange
      ec2Mock
        .on(CreateNetworkInterfaceCommand)
        .resolves({ NetworkInterface: { NetworkInterfaceId: NETWORK_INTERFACE_ID } });
      ec2Mock.on(ModifyNetworkInterfaceAttributeCommand).rejects(
        new EC2ServiceException({
          name: 'InvalidParameterValue',
          message: 'Value for parameter udpTimeout is invalid',
          $fault: 'client',
          $metadata: { httpStatusCode: 400 },
        }),
      );
      ec2Mock.on(DeleteNetworkInterfaceCommand).resolves({});

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        subnetId: SUBNET_ID,
        ipv4Prefixes: { count: 2 },
        ipv6Prefixes: { prefixes: ['2001:db8:0:0:1::/80'] },
        idleTimeouts: { udp: 45 },
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.commandCalls(CreateNetworkInterfaceCommand)[0]?.args[0].input).toMatchObject({
        Ipv4PrefixCount: 2,
        Ipv6Prefixes: [{ Ipv6Prefix: '2001:db8:0:0:1::/80' }],
      });
      expect(
        ec2Mock.commandCalls(ModifyNetworkInterfaceAttributeCommand)[0]?.args[0].input,
      ).toMatchObject({ ConnectionTrackingSpecification: { UdpTimeout: 45 } });
      expect(ec2Mock.commandCalls(DeleteNetworkInterfaceCommand)[0]?.args[0].input).toEqual({
        NetworkInterfaceId: NETWORK_INTERFACE_ID,
      });
    });

    it('should refuse an idle timeout out of range and a prefix list next to a count', async () => {
      // Act
      const responses = await Promise.all(
        [
          { idleTimeouts: { udp: 61 } },
          { idleTimeouts: {} },
          { ipv4Prefixes: { count: 1, prefixes: ['172.31.0.16/28'] } },
          { ipv6Addresses: { addresses: ['172.31.0.16'] } },
        ].map((settings) => callRoutes(routes, '/', 'POST', { subnetId: SUBNET_ID, ...settings })),
      );

      // Assert
      expect(responses.map((response) => response.status)).toEqual([400, 400, 400, 400]);
      expect(ec2Mock.calls()).toHaveLength(0);
    });
  });

  describe('POST /:networkInterfaceId/attach', () => {
    it('should attach at the lowest free device index of the instance', async () => {
      // Arrange
      ec2Mock.on(DescribeInstancesCommand).resolves({
        Reservations: [
          {
            Instances: [
              {
                InstanceId: INSTANCE_ID,
                NetworkInterfaces: [
                  { Attachment: { DeviceIndex: 0 } },
                  { Attachment: { DeviceIndex: 2 } },
                ],
              },
            ],
          },
        ],
      });
      ec2Mock.on(AttachNetworkInterfaceCommand).resolves({ AttachmentId: ATTACHMENT_ID });

      // Act
      const response = await callRoutes(routes, `/${NETWORK_INTERFACE_ID}/attach`, 'POST', {
        instanceId: INSTANCE_ID,
      });

      // Assert
      expect(response).toEqual({ status: 200, body: { attachmentId: ATTACHMENT_ID } });
      expect(ec2Mock.commandCalls(AttachNetworkInterfaceCommand)[0]?.args[0].input).toEqual({
        NetworkInterfaceId: NETWORK_INTERFACE_ID,
        InstanceId: INSTANCE_ID,
        DeviceIndex: 1,
      });
    });
  });

  describe('POST /:networkInterfaceId/detach', () => {
    it('should end the attachment that the page showed, not a newer one', async () => {
      // Arrange
      ec2Mock.on(DescribeNetworkInterfacesCommand).resolves({
        NetworkInterfaces: [
          {
            NetworkInterfaceId: NETWORK_INTERFACE_ID,
            Attachment: { AttachmentId: 'eni-attach-0000000000000000f' },
          },
        ],
      });
      ec2Mock.on(DetachNetworkInterfaceCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${NETWORK_INTERFACE_ID}/detach`, 'POST', {
        attachmentId: ATTACHMENT_ID,
        force: true,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(DetachNetworkInterfaceCommand)[0]?.args[0].input).toEqual({
        AttachmentId: ATTACHMENT_ID,
        Force: true,
      });
    });

    it('should answer 400 for an interface that is not attached', async () => {
      // Arrange
      ec2Mock.on(DescribeNetworkInterfacesCommand).resolves({
        NetworkInterfaces: [{ NetworkInterfaceId: NETWORK_INTERFACE_ID }],
      });

      // Act
      const response = await callRoutes(routes, `/${NETWORK_INTERFACE_ID}/detach`, 'POST', {});

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.commandCalls(DetachNetworkInterfaceCommand)).toHaveLength(0);
    });
  });

  describe('PATCH /:networkInterfaceId', () => {
    it('should send a description as one attribute change', async () => {
      // Arrange
      ec2Mock.on(ModifyNetworkInterfaceAttributeCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${NETWORK_INTERFACE_ID}`, 'PATCH', {
        description: 'new',
      });

      // Assert
      expect(response.status).toBe(204);
      expect(
        ec2Mock.commandCalls(ModifyNetworkInterfaceAttributeCommand)[0]?.args[0].input,
      ).toEqual({
        NetworkInterfaceId: NETWORK_INTERFACE_ID,
        Description: { Value: 'new' },
      });
    });

    it.each([
      ['the primary interface', { ...ATTACHMENT, DeviceIndex: 0 }, 1],
      ['a secondary interface', { ...ATTACHMENT, DeviceIndex: 1 }, 0],
      ['an interface that is not attached', undefined, 0],
    ])(
      'should change the source/destination check of %s',
      async (_, Attachment, instanceChanges) => {
        // Arrange
        ec2Mock.on(DescribeNetworkInterfacesCommand).resolves({
          NetworkInterfaces: [{ NetworkInterfaceId: NETWORK_INTERFACE_ID, Attachment }],
        });
        ec2Mock.on(ModifyNetworkInterfaceAttributeCommand).resolves({});
        ec2Mock.on(ModifyInstanceAttributeCommand).resolves({});

        // Act
        const response = await callRoutes(routes, `/${NETWORK_INTERFACE_ID}`, 'PATCH', {
          sourceDestCheck: false,
        });

        // Assert
        expect(response.status).toBe(204);
        expect(
          ec2Mock
            .commandCalls(ModifyNetworkInterfaceAttributeCommand)
            .map(({ args }) => args[0].input),
        ).toEqual([
          { NetworkInterfaceId: NETWORK_INTERFACE_ID, SourceDestCheck: { Value: false } },
        ]);
        expect(
          ec2Mock.commandCalls(ModifyInstanceAttributeCommand).map(({ args }) => args[0].input),
        ).toEqual(
          Array(instanceChanges).fill({
            InstanceId: INSTANCE_ID,
            SourceDestCheck: { Value: false },
          }),
        );
      },
    );

    it('should send the current idle timeouts with the changed one', async () => {
      // Arrange
      ec2Mock.on(DescribeNetworkInterfacesCommand).resolves({
        NetworkInterfaces: [
          {
            NetworkInterfaceId: NETWORK_INTERFACE_ID,
            ConnectionTrackingConfiguration: { TcpEstablishedTimeout: 600, UdpTimeout: 45 },
          },
        ],
      });
      ec2Mock.on(ModifyNetworkInterfaceAttributeCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${NETWORK_INTERFACE_ID}`, 'PATCH', {
        idleTimeouts: { udp: 50 },
      });

      // Assert
      expect(response.status).toBe(204);
      expect(
        ec2Mock.commandCalls(ModifyNetworkInterfaceAttributeCommand)[0]?.args[0].input,
      ).toEqual({
        NetworkInterfaceId: NETWORK_INTERFACE_ID,
        ConnectionTrackingSpecification: { TcpEstablishedTimeout: 600, UdpTimeout: 50 },
      });
    });

    it('should leave a security group alone that was added after the page loaded', async () => {
      // Arrange
      ec2Mock.on(DescribeNetworkInterfacesCommand).resolves({
        NetworkInterfaces: [
          {
            NetworkInterfaceId: NETWORK_INTERFACE_ID,
            Groups: [{ GroupId: GROUP_ID }, { GroupId: 'sg-0c' }],
          },
        ],
      });
      ec2Mock.on(ModifyNetworkInterfaceAttributeCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${NETWORK_INTERFACE_ID}`, 'PATCH', {
        loadedGroupIds: [GROUP_ID],
        groupIds: [GROUP_ID, 'sg-0b'],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(
        ec2Mock.commandCalls(ModifyNetworkInterfaceAttributeCommand)[0]?.args[0].input.Groups,
      ).toEqual([GROUP_ID, 'sg-0c', 'sg-0b']);
    });

    it('should change the termination behavior of the current attachment', async () => {
      // Arrange
      ec2Mock.on(DescribeNetworkInterfacesCommand).resolves({
        NetworkInterfaces: [
          { NetworkInterfaceId: NETWORK_INTERFACE_ID, Attachment: { AttachmentId: ATTACHMENT_ID } },
        ],
      });
      ec2Mock.on(ModifyNetworkInterfaceAttributeCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${NETWORK_INTERFACE_ID}`, 'PATCH', {
        deleteOnTermination: true,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(
        ec2Mock.commandCalls(ModifyNetworkInterfaceAttributeCommand)[0]?.args[0].input,
      ).toEqual({
        NetworkInterfaceId: NETWORK_INTERFACE_ID,
        Attachment: { AttachmentId: ATTACHMENT_ID, DeleteOnTermination: true },
      });
    });

    it('should refuse an empty security group list and two attributes at once', async () => {
      // Act
      const empty = await callRoutes(routes, `/${NETWORK_INTERFACE_ID}`, 'PATCH', {
        loadedGroupIds: [GROUP_ID],
        groupIds: [],
      });
      const both = await callRoutes(routes, `/${NETWORK_INTERFACE_ID}`, 'PATCH', {
        description: 'new',
        sourceDestCheck: true,
      });

      // Assert
      expect(empty.status).toBe(400);
      expect(both.status).toBe(400);
      expect(ec2Mock.calls()).toHaveLength(0);
    });
  });

  describe('PATCH /:networkInterfaceId with a network setting', () => {
    it('should reset the ENA queues of the attachment to the default', async () => {
      // Arrange
      ec2Mock.on(DescribeNetworkInterfacesCommand).resolves({
        NetworkInterfaces: [
          {
            NetworkInterfaceId: NETWORK_INTERFACE_ID,
            Attachment: { AttachmentId: ATTACHMENT_ID, EnaQueueCount: 4 },
          },
        ],
      });
      ec2Mock.on(ModifyNetworkInterfaceAttributeCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${NETWORK_INTERFACE_ID}`, 'PATCH', {
        enaQueueCount: null,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(
        ec2Mock.commandCalls(ModifyNetworkInterfaceAttributeCommand)[0]?.args[0].input,
      ).toEqual({
        NetworkInterfaceId: NETWORK_INTERFACE_ID,
        Attachment: { AttachmentId: ATTACHMENT_ID, DefaultEnaQueueCount: true },
      });
    });

    it('should refuse a queue count that is not a power of 2', async () => {
      // Act
      const response = await callRoutes(routes, `/${NETWORK_INTERFACE_ID}`, 'PATCH', {
        enaQueueCount: 3,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.calls()).toHaveLength(0);
    });
  });

  describe('PUT /:networkInterfaceId/ip-addresses', () => {
    const path = `/${NETWORK_INTERFACE_ID}/ip-addresses`;
    const OTHER_INTERFACE_ID = 'eni-0000000000000000f';

    function ipv6Refusal(): EC2ServiceException {
      return new EC2ServiceException({
        name: 'InvalidParameterValue',
        message: 'Subnet does not contain any IPv6 CIDR block ranges',
        $fault: 'client',
        $metadata: { httpStatusCode: 400 },
      });
    }

    const ALLOCATION_ID = 'eipalloc-0000000000000000a';

    function heldAddress(address: string, holderId: string, allocationId?: string) {
      return {
        NetworkInterfaceId: holderId,
        PrivateIpAddresses: [
          { PrivateIpAddress: address, Association: { AllocationId: allocationId } },
        ],
      };
    }

    /** The interface with one secondary address, and who holds the named addresses before. */
    function mockHolders(holders: ReturnType<typeof heldAddress>[]): void {
      ec2Mock.on(DescribeNetworkInterfacesCommand).resolves({ NetworkInterfaces: holders });
      ec2Mock
        .on(DescribeNetworkInterfacesCommand, { NetworkInterfaceIds: [NETWORK_INTERFACE_ID] })
        .resolves({
          NetworkInterfaces: [
            {
              NetworkInterfaceId: NETWORK_INTERFACE_ID,
              SubnetId: SUBNET_ID,
              PrivateIpAddresses: [
                { PrivateIpAddress: '172.31.0.5', Primary: true },
                { PrivateIpAddress: '172.31.0.6', Primary: false },
              ],
            },
          ],
        });
      ec2Mock.on(UnassignPrivateIpAddressesCommand).resolves({});
      ec2Mock.on(AssignPrivateIpAddressesCommand).callsFake((input) => ({
        AssignedPrivateIpAddresses: (input.PrivateIpAddresses ?? ['172.31.0.40']).map(
          (address: string) => ({ PrivateIpAddress: address }),
        ),
      }));
    }

    function sentChanges(): unknown[] {
      return ec2Mock
        .calls()
        .map((call) => call.args[0])
        .filter((command) => !/^Describe/.test(command.constructor.name))
        .map((command) => command.input);
    }

    it('should remove addresses last, when nothing can be refused any more', async () => {
      // Arrange
      mockHolders([]);
      ec2Mock.on(AssignIpv6AddressesCommand).resolves({ AssignedIpv6Addresses: ['2001:db8::a'] });

      // Act
      const response = await callRoutes(routes, path, 'PUT', {
        unassignIpv4: ['172.31.0.6'],
        assignIpv4: ['172.31.0.9'],
        assignIpv4Count: 2,
        assignIpv6: ['2001:db8::a'],
        allowReassignment: true,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(sentChanges()).toEqual([
        {
          NetworkInterfaceId: NETWORK_INTERFACE_ID,
          AllowReassignment: true,
          PrivateIpAddresses: ['172.31.0.9'],
        },
        {
          NetworkInterfaceId: NETWORK_INTERFACE_ID,
          AllowReassignment: true,
          SecondaryPrivateIpAddressCount: 2,
        },
        { NetworkInterfaceId: NETWORK_INTERFACE_ID, Ipv6Addresses: ['2001:db8::a'] },
        { NetworkInterfaceId: NETWORK_INTERFACE_ID, PrivateIpAddresses: ['172.31.0.6'] },
      ]);
    });

    it('should not touch an address to remove when a new one is refused', async () => {
      // Arrange
      mockHolders([]);
      ec2Mock.on(AssignIpv6AddressesCommand).rejects(ipv6Refusal());

      // Act
      const response = await callRoutes(routes, path, 'PUT', {
        unassignIpv4: ['172.31.0.6'],
        assignIpv4Count: 1,
        assignIpv6Count: 1,
      });

      // Assert
      expect(response).toEqual({
        status: 400,
        body: {
          error: {
            code: 'InvalidParameterValue',
            message: 'Subnet does not contain any IPv6 CIDR block ranges',
          },
        },
      });
      expect(
        ec2Mock
          .commandCalls(UnassignPrivateIpAddressesCommand)
          .map((call) => call.args[0].input.PrivateIpAddresses),
      ).toEqual([['172.31.0.40']]);
    });

    function mockIpv6Addresses(addresses: string[]): void {
      ec2Mock
        .on(DescribeNetworkInterfacesCommand, { NetworkInterfaceIds: [NETWORK_INTERFACE_ID] })
        .resolves({
          NetworkInterfaces: [
            {
              NetworkInterfaceId: NETWORK_INTERFACE_ID,
              SubnetId: SUBNET_ID,
              Ipv6Addresses: addresses.map((address) => ({ Ipv6Address: address })),
            },
          ],
        });
      ec2Mock.on(UnassignIpv6AddressesCommand).resolves({});
      ec2Mock.on(AssignIpv6AddressesCommand).callsFake((input) => ({
        AssignedIpv6Addresses: input.Ipv6Addresses ?? ['2001:db8::f'],
      }));
    }

    it('should replace an IPv6 address, the new one first', async () => {
      // Arrange
      mockIpv6Addresses(['2001:db8::1', '2001:db8::2']);

      // Act
      const response = await callRoutes(routes, path, 'PUT', {
        unassignIpv6: ['2001:db8::1'],
        assignIpv6Count: 1,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(sentChanges()).toEqual([
        { NetworkInterfaceId: NETWORK_INTERFACE_ID, Ipv6AddressCount: 1 },
        { NetworkInterfaceId: NETWORK_INTERFACE_ID, Ipv6Addresses: ['2001:db8::1'] },
      ]);
    });

    it('should make room first when the interface holds all the IPv6 addresses it can', async () => {
      // Arrange
      const held = Array.from({ length: 50 }, (_item, index) => `2001:db8::${index + 1}`);
      mockIpv6Addresses(held);
      ec2Mock.on(AssignIpv6AddressesCommand).rejectsOnce(ipv6Refusal()).resolves({});

      // Act
      const response = await callRoutes(routes, path, 'PUT', {
        unassignIpv6: ['2001:db8::1'],
        assignIpv6Count: 1,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(sentChanges()).toEqual([
        { NetworkInterfaceId: NETWORK_INTERFACE_ID, Ipv6Addresses: ['2001:db8::1'] },
        { NetworkInterfaceId: NETWORK_INTERFACE_ID, Ipv6AddressCount: 1 },
        { NetworkInterfaceId: NETWORK_INTERFACE_ID, Ipv6Addresses: ['2001:db8::1'] },
      ]);
    });

    it('should refuse to unassign an IPv6 address that is gone', async () => {
      // Arrange
      mockIpv6Addresses(['2001:db8::2']);

      // Act
      const response = await callRoutes(routes, path, 'PUT', { unassignIpv6: ['2001:db8::1'] });

      // Assert
      expect(response).toMatchObject({
        status: 409,
        body: { error: { code: 'ChangedSinceOpened' } },
      });
      expect(sentChanges()).toEqual([]);
    });

    it('should make room first on an interface at its limit, and undo that too', async () => {
      // Arrange: the interface takes a new address only after it gave 172.31.0.6 up
      const limit = new EC2ServiceException({
        name: 'PrivateIpAddressLimitExceeded',
        message: 'Number of private addresses will exceed limit.',
        $fault: 'client',
        $metadata: { httpStatusCode: 400 },
      });
      mockHolders([heldAddress('172.31.0.6', NETWORK_INTERFACE_ID, ALLOCATION_ID)]);
      ec2Mock
        .on(AssignPrivateIpAddressesCommand, { SecondaryPrivateIpAddressCount: 1 })
        .rejectsOnce(limit)
        .resolves({ AssignedPrivateIpAddresses: [{ PrivateIpAddress: '172.31.0.40' }] });
      ec2Mock.on(AssignIpv6AddressesCommand).rejects(ipv6Refusal());

      // Act
      const response = await callRoutes(routes, path, 'PUT', {
        unassignIpv4: ['172.31.0.6'],
        assignIpv4Count: 1,
        assignIpv6Count: 1,
      });

      // Assert
      expect(response.status).toBe(400);
      const target = { NetworkInterfaceId: NETWORK_INTERFACE_ID };
      const automatic = { ...target, AllowReassignment: false, SecondaryPrivateIpAddressCount: 1 };
      expect(sentChanges()).toEqual([
        automatic,
        { ...target, PrivateIpAddresses: ['172.31.0.6'] },
        automatic,
        { ...target, Ipv6AddressCount: 1 },
        { ...target, PrivateIpAddresses: ['172.31.0.40'] },
        { ...target, AllowReassignment: false, PrivateIpAddresses: ['172.31.0.6'] },
      ]);
    });

    it('should change nothing when an address to remove is gone already', async () => {
      // Arrange
      mockHolders([]);

      // Act
      const response = await callRoutes(routes, path, 'PUT', {
        unassignIpv4: ['172.31.0.6', '172.31.0.7'],
        assignIpv4Count: 1,
      });

      // Assert
      expect(response).toMatchObject({
        status: 409,
        body: { error: { code: 'ChangedSinceOpened' } },
      });
      expect(sentChanges()).toEqual([]);
    });

    it('should undo only the addresses that this request added or moved', async () => {
      // Arrange
      mockHolders([
        heldAddress('172.31.0.7', NETWORK_INTERFACE_ID),
        heldAddress('172.31.0.8', OTHER_INTERFACE_ID),
      ]);
      ec2Mock.on(AssignIpv6AddressesCommand).rejects(ipv6Refusal());

      // Act
      const response = await callRoutes(routes, path, 'PUT', {
        assignIpv4: ['172.31.0.7', '172.31.0.8', '172.31.0.9'],
        assignIpv6Count: 1,
        allowReassignment: true,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(
        ec2Mock
          .commandCalls(UnassignPrivateIpAddressesCommand)
          .map((call) => call.args[0].input.PrivateIpAddresses),
      ).toEqual([['172.31.0.9']]);
      expect(ec2Mock.commandCalls(AssignPrivateIpAddressesCommand).at(-1)?.args[0].input).toEqual({
        NetworkInterfaceId: OTHER_INTERFACE_ID,
        AllowReassignment: true,
        PrivateIpAddresses: ['172.31.0.8'],
      });
      expect(ec2Mock.commandCalls(AssociateAddressCommand)).toHaveLength(0);
    });

    it('should give a moved address back with its Elastic IP address', async () => {
      // Arrange: the emulator drops the Elastic IP address of a moved address, but not its record
      const association = { AllocationId: ALLOCATION_ID, AssociationId: 'eipassoc-1' };
      mockHolders([]);
      ec2Mock
        .on(DescribeNetworkInterfacesCommand, {
          Filters: [
            { Name: 'subnet-id', Values: [SUBNET_ID] },
            { Name: 'addresses.private-ip-address', Values: ['172.31.0.8'] },
          ],
        })
        .resolvesOnce({
          NetworkInterfaces: [heldAddress('172.31.0.8', OTHER_INTERFACE_ID, ALLOCATION_ID)],
        })
        .resolves({ NetworkInterfaces: [heldAddress('172.31.0.8', OTHER_INTERFACE_ID)] });
      ec2Mock
        .on(DescribeAddressesCommand)
        .resolves({ Addresses: [{ ...association, PrivateIpAddress: '172.31.0.8' }] });
      ec2Mock.on(DisassociateAddressCommand).resolves({});
      ec2Mock.on(AssociateAddressCommand).resolves({});
      ec2Mock.on(AssignIpv6AddressesCommand).rejects(ipv6Refusal());

      // Act
      await callRoutes(routes, path, 'PUT', {
        assignIpv4: ['172.31.0.8'],
        assignIpv6Count: 1,
        allowReassignment: true,
      });

      // Assert
      expect(sentChanges().slice(-3)).toEqual([
        {
          NetworkInterfaceId: OTHER_INTERFACE_ID,
          AllowReassignment: true,
          PrivateIpAddresses: ['172.31.0.8'],
        },
        { AssociationId: 'eipassoc-1' },
        {
          AllocationId: ALLOCATION_ID,
          NetworkInterfaceId: OTHER_INTERFACE_ID,
          PrivateIpAddress: '172.31.0.8',
          AllowReassociation: false,
        },
      ]);
    });

    it('should name what stayed when an undo fails', async () => {
      // Arrange
      mockHolders([heldAddress('172.31.0.8', OTHER_INTERFACE_ID)]);
      ec2Mock
        .on(AssignPrivateIpAddressesCommand, { NetworkInterfaceId: OTHER_INTERFACE_ID })
        .rejects(new Error('refused'));
      ec2Mock
        .on(AssignIpv6AddressesCommand)
        .resolvesOnce({ AssignedIpv6Addresses: ['2001:db8::a'] })
        .rejects(ipv6Refusal());
      ec2Mock.on(UnassignIpv6AddressesCommand).rejects(new Error('not implemented'));

      // Act
      const response = await callRoutes(routes, path, 'PUT', {
        assignIpv4: ['172.31.0.8'],
        assignIpv6: ['2001:db8::a'],
        assignIpv6Count: 1,
        allowReassignment: true,
      });

      // Assert
      expect(response.body).toMatchObject({
        error: {
          message:
            `Subnet does not contain any IPv6 CIDR block ranges. ` +
            `2001:db8::a stayed on ${NETWORK_INTERFACE_ID}. ` +
            `172.31.0.8 moved from ${OTHER_INTERFACE_ID} to ${NETWORK_INTERFACE_ID} and stayed there. ` +
            `Check the IP addresses of ${NETWORK_INTERFACE_ID} before you save again.`,
        },
      });
    });

    it('should refuse text that is not an IP address', async () => {
      // Act
      const response = await callRoutes(routes, path, 'PUT', { assignIpv4: ['172.31.0.300'] });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.calls()).toHaveLength(0);
    });
  });

  describe('PUT /:networkInterfaceId/ipv6-prefixes', () => {
    const path = `/${NETWORK_INTERFACE_ID}/ipv6-prefixes`;
    const PREFIX = '2001:db8:0:0:1::/80';
    const OTHER_PREFIX = '2001:db8:0:0:2::/80';

    beforeEach(() => {
      ec2Mock.on(DescribeNetworkInterfacesCommand).resolves({
        NetworkInterfaces: [
          { NetworkInterfaceId: NETWORK_INTERFACE_ID, Ipv6Prefixes: [{ Ipv6Prefix: PREFIX }] },
        ],
      });
      ec2Mock.on(AssignIpv6AddressesCommand).resolves({ AssignedIpv6Prefixes: [OTHER_PREFIX] });
      ec2Mock.on(UnassignIpv6AddressesCommand).resolves({});
    });

    it('should assign the new prefixes, then unassign the old ones', async () => {
      // Act
      const response = await callRoutes(routes, path, 'PUT', {
        unassign: [PREFIX],
        assign: { count: 1 },
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.calls().map((call) => call.args[0].input)).toEqual([
        { NetworkInterfaceIds: [NETWORK_INTERFACE_ID] },
        { NetworkInterfaceId: NETWORK_INTERFACE_ID, Ipv6PrefixCount: 1 },
        { NetworkInterfaceId: NETWORK_INTERFACE_ID, Ipv6Prefixes: [PREFIX] },
      ]);
    });

    it('should make room first when the interface holds all the prefixes it can', async () => {
      // Arrange
      const held = Array.from({ length: 50 }, (_item, index) => `2001:db8:0:0:${index + 1}::/80`);
      ec2Mock.on(DescribeNetworkInterfacesCommand).resolves({
        NetworkInterfaces: [
          {
            NetworkInterfaceId: NETWORK_INTERFACE_ID,
            Ipv6Prefixes: held.map((prefix) => ({ Ipv6Prefix: prefix })),
          },
        ],
      });
      ec2Mock.on(AssignIpv6AddressesCommand).rejectsOnce(new Error('refused')).resolves({});

      // Act
      await callRoutes(routes, path, 'PUT', { unassign: [PREFIX], assign: { count: 1 } });

      // Assert: the refused new prefix gives the old one back
      expect(
        ec2Mock
          .calls()
          .slice(1)
          .map((call) => call.args[0].input),
      ).toEqual([
        { NetworkInterfaceId: NETWORK_INTERFACE_ID, Ipv6Prefixes: [PREFIX] },
        { NetworkInterfaceId: NETWORK_INTERFACE_ID, Ipv6PrefixCount: 1 },
        { NetworkInterfaceId: NETWORK_INTERFACE_ID, Ipv6Prefixes: [PREFIX] },
      ]);
    });

    it('should take the new prefixes back when an old one cannot be unassigned', async () => {
      // Arrange
      ec2Mock.on(UnassignIpv6AddressesCommand).rejectsOnce(new Error('refused')).resolves({});

      // Act
      await callRoutes(routes, path, 'PUT', {
        unassign: [PREFIX],
        assign: { prefixes: [OTHER_PREFIX] },
      });

      // Assert
      expect(
        ec2Mock
          .commandCalls(UnassignIpv6AddressesCommand)
          .map((call) => call.args[0].input.Ipv6Prefixes),
      ).toEqual([[PREFIX], [OTHER_PREFIX]]);
    });

    it('should refuse to unassign a prefix that is gone', async () => {
      // Act
      const response = await callRoutes(routes, path, 'PUT', { unassign: [OTHER_PREFIX] });

      // Assert
      expect(response.status).toBe(409);
      expect(ec2Mock.commandCalls(UnassignIpv6AddressesCommand)).toHaveLength(0);
    });

    it('should refuse a change without any prefix', async () => {
      // Act
      const response = await callRoutes(routes, path, 'PUT', {});

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.calls()).toHaveLength(0);
    });
  });
});
