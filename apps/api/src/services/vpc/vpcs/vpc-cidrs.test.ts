import {
  AssociateVpcCidrBlockCommand,
  DescribeVpcsCommand,
  DisassociateVpcCidrBlockCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createVpcsRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const VPC_ID = 'vpc-0a';
const SECONDARY_ID = 'vpc-cidr-assoc-02';
const REMOVED_ID = 'vpc-cidr-assoc-03';
const CIDR_BLOCKS_PATH = `/${VPC_ID}/cidr-blocks`;

const routes = createVpcsRoutes(createTestContext());

beforeEach(() => {
  ec2Mock.reset();
});

describe('POST /api/vpc/vpcs/:vpcId/cidr-blocks', () => {
  it('should add a secondary IPv4 block', async () => {
    // Arrange
    ec2Mock.on(AssociateVpcCidrBlockCommand).resolves({
      CidrBlockAssociation: { AssociationId: SECONDARY_ID, CidrBlock: '10.1.0.0/16' },
    });

    // Act
    const response = await callRoutes(routes, CIDR_BLOCKS_PATH, 'POST', {
      ipVersion: 'ipv4',
      cidrBlock: '10.1.0.0/16',
    });

    // Assert
    expect(response).toEqual({
      status: 201,
      body: { cidrBlock: { associationId: SECONDARY_ID, cidrBlock: '10.1.0.0/16' } },
    });
    expect(ec2Mock.commandCalls(AssociateVpcCidrBlockCommand)[0]?.args[0].input).toEqual({
      VpcId: VPC_ID,
      CidrBlock: '10.1.0.0/16',
    });
  });

  it('should ask for an Amazon-provided IPv6 block', async () => {
    // Arrange
    ec2Mock.on(AssociateVpcCidrBlockCommand).resolves({
      Ipv6CidrBlockAssociation: {
        AssociationId: 'vpc-cidr-assoc-06',
        Ipv6CidrBlock: '2600:1f00:4:f00::/56',
      },
    });

    // Act
    const response = await callRoutes(routes, CIDR_BLOCKS_PATH, 'POST', { ipVersion: 'ipv6' });

    // Assert
    expect(response.body).toEqual({
      cidrBlock: { associationId: 'vpc-cidr-assoc-06', cidrBlock: '2600:1f00:4:f00::/56' },
    });
    expect(ec2Mock.commandCalls(AssociateVpcCidrBlockCommand)[0]?.args[0].input).toEqual({
      VpcId: VPC_ID,
      AmazonProvidedIpv6CidrBlock: true,
      Ipv6CidrBlockNetworkBorderGroup: 'us-east-1',
    });
  });

  it.each([
    ['no address family', { cidrBlock: '10.1.0.0/16' }],
    ['an IPv4 block without its CIDR', { ipVersion: 'ipv4' }],
    ['a block larger than /16', { ipVersion: 'ipv4', cidrBlock: '10.0.0.0/8' }],
  ])('should refuse %s', async (_case, body) => {
    // Act
    const response = await callRoutes(routes, CIDR_BLOCKS_PATH, 'POST', body);

    // Assert
    expect(response.status).toBe(400);
    expect(ec2Mock.calls()).toHaveLength(0);
  });
});

describe('DELETE /api/vpc/vpcs/:vpcId/cidr-blocks/:associationId', () => {
  beforeEach(() => {
    ec2Mock.on(DescribeVpcsCommand).resolves({
      Vpcs: [
        {
          VpcId: VPC_ID,
          CidrBlock: '10.0.0.0/16',
          CidrBlockAssociationSet: [
            {
              AssociationId: SECONDARY_ID,
              CidrBlock: '10.1.0.0/16',
              CidrBlockState: { State: 'associated' },
            },
            {
              AssociationId: REMOVED_ID,
              CidrBlock: '10.2.0.0/16',
              CidrBlockState: { State: 'disassociated' },
            },
          ],
        },
      ],
    });
    ec2Mock.on(DisassociateVpcCidrBlockCommand).resolves({});
  });

  it('should remove a block of the VPC', async () => {
    // Act
    const response = await callRoutes(routes, `${CIDR_BLOCKS_PATH}/${SECONDARY_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(DisassociateVpcCidrBlockCommand)[0]?.args[0].input).toEqual({
      AssociationId: SECONDARY_ID,
    });
  });

  it.each([
    ['a block of another VPC', 'vpc-cidr-assoc-0ff'],
    ['a block that is already removed', REMOVED_ID],
  ])('should answer 404 for %s', async (_case, associationId) => {
    // Act
    const response = await callRoutes(routes, `${CIDR_BLOCKS_PATH}/${associationId}`, 'DELETE');

    // Assert
    expect(response.status).toBe(404);
    expect(ec2Mock.commandCalls(DisassociateVpcCidrBlockCommand)).toHaveLength(0);
  });
});
