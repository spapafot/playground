import {
  AllocateAddressCommand,
  AssociateAddressCommand,
  DescribeAddressesCommand,
  DisassociateAddressCommand,
  EC2Client,
  ReleaseAddressCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createElasticIpsRoutes } from './routes.js';

const ALLOCATION_ID = 'eipalloc-0000000000000000a';
const ASSOCIATION_ID = 'eipassoc-0000000000000000a';
const INSTANCE_ID = 'i-0000000000000000a';
const NETWORK_INTERFACE_ID = 'eni-0000000000000000a';

const ec2Mock = mockClient(EC2Client);
const routes = createElasticIpsRoutes(createTestContext());

beforeEach(() => {
  ec2Mock.reset();
});

describe('EC2 Elastic IP routes', () => {
  describe('GET /', () => {
    it('should list the addresses with their association', async () => {
      // Arrange
      ec2Mock.on(DescribeAddressesCommand).resolves({
        Addresses: [
          {
            AllocationId: ALLOCATION_ID,
            PublicIp: '54.0.0.10',
            Domain: 'vpc',
            AssociationId: ASSOCIATION_ID,
            InstanceId: INSTANCE_ID,
            NetworkInterfaceId: NETWORK_INTERFACE_ID,
            NetworkInterfaceOwnerId: '000000000000',
            PrivateIpAddress: '172.31.0.5',
            NetworkBorderGroup: 'us-east-1',
            PublicIpv4Pool: 'amazon',
            Tags: [{ Key: 'Name', Value: 'web' }],
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/');

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          addresses: [
            {
              allocationId: ALLOCATION_ID,
              publicIp: '54.0.0.10',
              name: 'web',
              domain: 'vpc',
              associationId: ASSOCIATION_ID,
              instanceId: INSTANCE_ID,
              networkInterfaceId: NETWORK_INTERFACE_ID,
              networkInterfaceOwnerId: '000000000000',
              privateIpAddress: '172.31.0.5',
              networkBorderGroup: 'us-east-1',
              publicIpv4Pool: 'amazon',
              tags: [{ key: 'Name', value: 'web' }],
            },
          ],
        },
      });
    });
  });

  describe('GET /:allocationId', () => {
    it('should answer 404 when the emulator returns no address', async () => {
      // Arrange
      ec2Mock.on(DescribeAddressesCommand).resolves({ Addresses: [] });

      // Act
      const response = await callRoutes(routes, `/${ALLOCATION_ID}`);

      // Assert
      expect(response.status).toBe(404);
    });
  });

  describe('POST /', () => {
    it('should allocate a VPC address in the network border group with its tags', async () => {
      // Arrange
      ec2Mock
        .on(AllocateAddressCommand)
        .resolves({ AllocationId: ALLOCATION_ID, PublicIp: '54.0.0.10' });

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        networkBorderGroup: 'us-east-1',
        tags: [{ key: 'Name', value: 'web' }],
      });

      // Assert
      expect(response).toEqual({
        status: 201,
        body: { address: { allocationId: ALLOCATION_ID, publicIp: '54.0.0.10' } },
      });
      expect(ec2Mock.commandCalls(AllocateAddressCommand)[0]?.args[0].input).toEqual({
        Domain: 'vpc',
        NetworkBorderGroup: 'us-east-1',
        TagSpecifications: [{ ResourceType: 'elastic-ip', Tags: [{ Key: 'Name', Value: 'web' }] }],
      });
    });
  });

  describe('POST /:allocationId/associate', () => {
    it('should associate to an instance at a private address', async () => {
      // Arrange
      ec2Mock.on(AssociateAddressCommand).resolves({ AssociationId: ASSOCIATION_ID });

      // Act
      const response = await callRoutes(routes, `/${ALLOCATION_ID}/associate`, 'POST', {
        instanceId: INSTANCE_ID,
        privateIpAddress: '172.31.0.5',
        allowReassociation: true,
      });

      // Assert
      expect(response).toEqual({ status: 200, body: { associationId: ASSOCIATION_ID } });
      expect(ec2Mock.commandCalls(AssociateAddressCommand)[0]?.args[0].input).toEqual({
        AllocationId: ALLOCATION_ID,
        InstanceId: INSTANCE_ID,
        PrivateIpAddress: '172.31.0.5',
        AllowReassociation: true,
      });
    });

    it('should refuse a request that names both an instance and an interface', async () => {
      // Act
      const response = await callRoutes(routes, `/${ALLOCATION_ID}/associate`, 'POST', {
        instanceId: INSTANCE_ID,
        networkInterfaceId: NETWORK_INTERFACE_ID,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.calls()).toHaveLength(0);
    });
  });

  describe('POST /:allocationId/disassociate', () => {
    it('should disassociate by the association ID', async () => {
      // Arrange
      ec2Mock.on(DisassociateAddressCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${ALLOCATION_ID}/disassociate`, 'POST', {
        associationId: ASSOCIATION_ID,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(DisassociateAddressCommand)[0]?.args[0].input).toEqual({
        AssociationId: ASSOCIATION_ID,
      });
    });
  });

  describe('DELETE /:allocationId', () => {
    it('should answer 409 while the address is in use', async () => {
      // Arrange
      ec2Mock.on(ReleaseAddressCommand).rejects(
        Object.assign(new Error('Address 54.0.0.10 is in use.'), {
          name: 'InvalidIPAddress.InUse',
          $metadata: { httpStatusCode: 400 },
        }),
      );

      // Act
      const response = await callRoutes(routes, `/${ALLOCATION_ID}`, 'DELETE');

      // Assert
      expect(response.status).toBe(409);
    });
  });
});
