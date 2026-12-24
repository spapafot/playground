import {
  AllocateAddressCommand,
  AssociateAddressCommand,
  DescribeAddressesAttributeCommand,
  DescribeAddressesCommand,
  DescribeAddressTransfersCommand,
  DescribeNatGatewaysCommand,
  DisableAddressTransferCommand,
  DisassociateAddressCommand,
  EC2Client,
  EnableAddressTransferCommand,
  ModifyAddressAttributeCommand,
  ReleaseAddressCommand,
  ResetAddressAttributeCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createElasticIpsRoutes } from './routes.js';

const ALLOCATION_ID = 'eipalloc-0000000000000000a';
const ASSOCIATION_ID = 'eipassoc-0000000000000000a';
const INSTANCE_ID = 'i-0000000000000000a';
const NETWORK_INTERFACE_ID = 'eni-0000000000000000a';

const OTHER_ACCOUNT_ID = '111122223333';

const ec2Mock = mockClient(EC2Client);
const routes = createElasticIpsRoutes(createTestContext());

beforeEach(() => {
  ec2Mock.reset();
  ec2Mock.on(DescribeAddressesAttributeCommand).resolves({ Addresses: [] });
  ec2Mock.on(DescribeAddressTransfersCommand).resolves({ AddressTransfers: [] });
  ec2Mock.on(DescribeNatGatewaysCommand).resolves({ NatGateways: [] });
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
              reverseDnsRecord: null,
              reverseDnsUpdateStatus: null,
              transfer: null,
              tags: [{ key: 'Name', value: 'web' }],
            },
          ],
        },
      });
    });
  });

  describe('GET /:allocationId', () => {
    it('should add the reverse DNS record and the transfer of the address', async () => {
      // Arrange
      ec2Mock
        .on(DescribeAddressesCommand)
        .resolves({ Addresses: [{ AllocationId: ALLOCATION_ID }] });
      ec2Mock.on(DescribeAddressesAttributeCommand, { AllocationIds: [ALLOCATION_ID] }).resolves({
        Addresses: [
          {
            AllocationId: ALLOCATION_ID,
            PtrRecord: 'mail.example.com.',
            PtrRecordUpdate: { Value: 'mail.example.com.', Status: 'PENDING' },
          },
        ],
      });
      ec2Mock.on(DescribeAddressTransfersCommand, { AllocationIds: [ALLOCATION_ID] }).resolves({
        AddressTransfers: [
          {
            AllocationId: ALLOCATION_ID,
            TransferAccountId: OTHER_ACCOUNT_ID,
            TransferOfferExpirationTimestamp: new Date('2030-01-08T00:00:00Z'),
            AddressTransferStatus: 'pending',
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${ALLOCATION_ID}`);

      // Assert
      expect(response.body).toMatchObject({
        address: {
          reverseDnsRecord: 'mail.example.com.',
          reverseDnsUpdateStatus: 'PENDING',
          transfer: {
            accountId: OTHER_ACCOUNT_ID,
            status: 'pending',
            expiresAt: '2030-01-08T00:00:00.000Z',
          },
        },
      });
    });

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
      ec2Mock
        .on(DescribeAddressesCommand)
        .resolves({ Addresses: [{ AllocationId: ALLOCATION_ID, AssociationId: ASSOCIATION_ID }] });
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

  describe('the address of a NAT gateway', () => {
    const NAT_GATEWAY_ID = 'nat-0000000000000000a';

    function stubNatGateway(isPrimary: boolean): void {
      ec2Mock.on(DescribeAddressesCommand).resolves({
        Addresses: [{ AllocationId: ALLOCATION_ID, AssociationId: ASSOCIATION_ID }],
      });
      ec2Mock.on(DescribeNatGatewaysCommand).resolves({
        NatGateways: [
          { NatGatewayId: 'nat-0000000000000000b', NatGatewayAddresses: [{}] },
          {
            NatGatewayId: NAT_GATEWAY_ID,
            NatGatewayAddresses: [
              { AssociationId: ASSOCIATION_ID, PublicIp: '54.0.0.10', IsPrimary: isPrimary },
            ],
          },
        ],
      });
    }

    it.each([
      [true, 'Delete the NAT gateway to free it.'],
      [false, 'Remove it from the secondary addresses of the NAT gateway.'],
    ])('should not be disassociated (primary: %s)', async (isPrimary, wayOut) => {
      // Arrange
      stubNatGateway(isPrimary);

      // Act
      const response = await callRoutes(routes, `/${ALLOCATION_ID}/disassociate`, 'POST', {
        associationId: ASSOCIATION_ID,
      });

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({
        error: {
          message: `The NAT gateway ${NAT_GATEWAY_ID} uses the address 54.0.0.10. ${wayOut}`,
        },
      });
      expect(ec2Mock.commandCalls(DisassociateAddressCommand)).toHaveLength(0);
    });

    it('should not move to an instance', async () => {
      // Arrange
      stubNatGateway(true);

      // Act
      const response = await callRoutes(routes, `/${ALLOCATION_ID}/associate`, 'POST', {
        instanceId: INSTANCE_ID,
        allowReassociation: true,
      });

      // Assert
      expect(response.status).toBe(409);
      expect(ec2Mock.commandCalls(AssociateAddressCommand)).toHaveLength(0);
    });
  });

  describe('PUT /:allocationId/reverse-dns', () => {
    it('should set the domain name of the record', async () => {
      // Arrange
      ec2Mock.on(ModifyAddressAttributeCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${ALLOCATION_ID}/reverse-dns`, 'PUT', {
        domainName: 'mail.example.com',
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(ModifyAddressAttributeCommand)[0]?.args[0].input).toEqual({
        AllocationId: ALLOCATION_ID,
        DomainName: 'mail.example.com',
      });
    });

    it('should reset the attribute when the domain name is null', async () => {
      // Arrange
      ec2Mock.on(ResetAddressAttributeCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${ALLOCATION_ID}/reverse-dns`, 'PUT', {
        domainName: null,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(ResetAddressAttributeCommand)[0]?.args[0].input).toEqual({
        AllocationId: ALLOCATION_ID,
        Attribute: 'domain-name',
      });
    });

    it.each(['localhost', 'not a domain', '-mail.example.com', ''])(
      'should refuse the domain name "%s"',
      async (domainName) => {
        // Act
        const response = await callRoutes(routes, `/${ALLOCATION_ID}/reverse-dns`, 'PUT', {
          domainName,
        });

        // Assert
        expect(response.status).toBe(400);
        expect(ec2Mock.calls()).toHaveLength(0);
      },
    );
  });

  describe('/:allocationId/transfer', () => {
    it('should offer the address to the other account', async () => {
      // Arrange
      ec2Mock
        .on(DescribeAddressesCommand)
        .resolves({ Addresses: [{ AllocationId: ALLOCATION_ID }] });
      ec2Mock.on(DescribeAddressesAttributeCommand).resolves({});
      ec2Mock.on(DescribeAddressTransfersCommand).resolves({});
      ec2Mock.on(EnableAddressTransferCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${ALLOCATION_ID}/transfer`, 'PUT', {
        accountId: OTHER_ACCOUNT_ID,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(EnableAddressTransferCommand)[0]?.args[0].input).toEqual({
        AllocationId: ALLOCATION_ID,
        TransferAccountId: OTHER_ACCOUNT_ID,
      });
    });

    it('should keep an offer to another account that was made after the page loaded', async () => {
      // Arrange
      ec2Mock
        .on(DescribeAddressesCommand)
        .resolves({ Addresses: [{ AllocationId: ALLOCATION_ID }] });
      ec2Mock.on(DescribeAddressesAttributeCommand).resolves({});
      ec2Mock.on(DescribeAddressTransfersCommand).resolves({
        AddressTransfers: [
          {
            AllocationId: ALLOCATION_ID,
            TransferAccountId: OTHER_ACCOUNT_ID,
            AddressTransferStatus: 'pending',
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${ALLOCATION_ID}/transfer`, 'PUT', {
        accountId: '444455556666',
      });

      // Assert
      expect(response.status).toBe(409);
      expect(ec2Mock.commandCalls(EnableAddressTransferCommand)).toHaveLength(0);
    });

    it('should refuse an account ID that does not have 12 digits', async () => {
      // Act
      const response = await callRoutes(routes, `/${ALLOCATION_ID}/transfer`, 'PUT', {
        accountId: '1234',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.calls()).toHaveLength(0);
    });

    it('should take the offer back', async () => {
      // Arrange
      ec2Mock.on(DisableAddressTransferCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${ALLOCATION_ID}/transfer`, 'DELETE');

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(DisableAddressTransferCommand)[0]?.args[0].input).toEqual({
        AllocationId: ALLOCATION_ID,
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
