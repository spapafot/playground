import {
  AssignIpv6AddressesCommand,
  AssignPrivateIpAddressesCommand,
  AttachNetworkInterfaceCommand,
  CreateNetworkInterfaceCommand,
  DeleteNetworkInterfaceCommand,
  DescribeInstancesCommand,
  DescribeNetworkInterfacesCommand,
  DetachNetworkInterfaceCommand,
  EC2Client,
  EC2ServiceException,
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
        ].map((settings) => callRoutes(routes, '/', 'POST', { subnetId: SUBNET_ID, ...settings })),
      );

      // Assert
      expect(responses.map((response) => response.status)).toEqual([400, 400, 400]);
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
    it.each([
      [{ description: 'new' }, { Description: { Value: 'new' } }],
      [{ sourceDestCheck: false }, { SourceDestCheck: { Value: false } }],
    ])('should send %j as one attribute change', async (body, expected) => {
      // Arrange
      ec2Mock.on(ModifyNetworkInterfaceAttributeCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${NETWORK_INTERFACE_ID}`, 'PATCH', body);

      // Assert
      expect(response.status).toBe(204);
      expect(
        ec2Mock.commandCalls(ModifyNetworkInterfaceAttributeCommand)[0]?.args[0].input,
      ).toEqual({
        NetworkInterfaceId: NETWORK_INTERFACE_ID,
        ...expected,
      });
    });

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

    /** The network interfaces that hold the named addresses before the change. */
    function mockHolders(holders: Record<string, string>): void {
      ec2Mock.on(DescribeNetworkInterfacesCommand).resolves({
        NetworkInterfaces: [{ NetworkInterfaceId: NETWORK_INTERFACE_ID, SubnetId: SUBNET_ID }],
      });
      ec2Mock
        .on(DescribeNetworkInterfacesCommand, {
          Filters: [
            { Name: 'subnet-id', Values: [SUBNET_ID] },
            { Name: 'addresses.private-ip-address', Values: Object.keys(holders) },
          ],
        })
        .resolves({
          NetworkInterfaces: Object.entries(holders).flatMap(([address, holderId]) =>
            holderId
              ? [
                  {
                    NetworkInterfaceId: holderId,
                    PrivateIpAddresses: [{ PrivateIpAddress: address }],
                  },
                ]
              : [],
          ),
        });
    }

    it('should remove addresses before it adds the named and the picked ones', async () => {
      // Arrange
      mockHolders({ '172.31.0.9': '' });
      ec2Mock.on(UnassignPrivateIpAddressesCommand).resolves({});
      ec2Mock.on(AssignPrivateIpAddressesCommand).resolves({ AssignedPrivateIpAddresses: [] });

      // Act
      const response = await callRoutes(routes, path, 'PUT', {
        unassignIpv4: ['172.31.0.6'],
        assignIpv4: ['172.31.0.9'],
        assignIpv4Count: 2,
        allowReassignment: true,
      });

      // Assert
      expect(response.status).toBe(204);
      const changes = ec2Mock
        .calls()
        .filter((call) => !(call.args[0] instanceof DescribeNetworkInterfacesCommand));
      expect(changes.map((call) => call.args[0].input)).toEqual([
        { NetworkInterfaceId: NETWORK_INTERFACE_ID, PrivateIpAddresses: ['172.31.0.6'] },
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
      ]);
    });

    it('should undo only the addresses that this request added or moved', async () => {
      // Arrange
      mockHolders({
        '172.31.0.7': NETWORK_INTERFACE_ID,
        '172.31.0.8': OTHER_INTERFACE_ID,
        '172.31.0.9': '',
      });
      ec2Mock.on(UnassignPrivateIpAddressesCommand).resolves({});
      // EC2 answers every named address, the one that the interface had already too
      ec2Mock.on(AssignPrivateIpAddressesCommand).resolves({
        AssignedPrivateIpAddresses: ['172.31.0.7', '172.31.0.8', '172.31.0.9'].map((address) => ({
          PrivateIpAddress: address,
        })),
      });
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
    });

    it('should say so when an added IPv6 address cannot be taken back', async () => {
      // Arrange
      mockHolders({});
      ec2Mock
        .on(AssignIpv6AddressesCommand)
        .resolvesOnce({ AssignedIpv6Addresses: ['2001:db8::a'] })
        .rejects(ipv6Refusal());
      ec2Mock.on(UnassignIpv6AddressesCommand).rejects(new Error('not implemented'));

      // Act
      const response = await callRoutes(routes, path, 'PUT', {
        assignIpv6: ['2001:db8::a'],
        assignIpv6Count: 1,
      });

      // Assert
      expect(response.body).toMatchObject({
        error: {
          message: `Subnet does not contain any IPv6 CIDR block ranges Some of the changes could not be undone and stayed. Check the IP addresses of ${NETWORK_INTERFACE_ID} before you save again.`,
        },
      });
    });

    it('should put the earlier changes back when a later one is refused', async () => {
      // Arrange
      mockHolders({});
      ec2Mock.on(UnassignPrivateIpAddressesCommand).resolves({});
      ec2Mock
        .on(AssignPrivateIpAddressesCommand)
        .resolves({ AssignedPrivateIpAddresses: [{ PrivateIpAddress: '172.31.0.9' }] });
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
      ).toEqual([['172.31.0.6'], ['172.31.0.9']]);
      expect(
        ec2Mock.commandCalls(AssignPrivateIpAddressesCommand).at(-1)?.args[0].input,
      ).toMatchObject({ PrivateIpAddresses: ['172.31.0.6'] });
    });

    it('should refuse text that is not an IP address', async () => {
      // Act
      const response = await callRoutes(routes, path, 'PUT', { assignIpv4: ['172.31.0.300'] });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.calls()).toHaveLength(0);
    });
  });
});
