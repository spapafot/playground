import {
  CreateTransitGatewayVpcAttachmentCommand,
  DeleteTransitGatewayVpcAttachmentCommand,
  DescribeTransitGatewayAttachmentsCommand,
  DescribeTransitGatewayVpcAttachmentsCommand,
  DescribeVpcsCommand,
  EC2Client,
  ModifyTransitGatewayVpcAttachmentCommand,
  type TransitGatewayAttachment,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createTransitGatewayAttachmentsRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const ATTACHMENT_ID = 'tgw-attach-0abc';
const VPC_ATTACHMENT: TransitGatewayAttachment = {
  TransitGatewayAttachmentId: ATTACHMENT_ID,
  TransitGatewayId: 'tgw-0abc',
  ResourceType: 'vpc',
  ResourceId: 'vpc-0abc',
  State: 'available',
  Association: { TransitGatewayRouteTableId: 'tgw-rtb-0abc', State: 'associated' },
};
const SETTINGS = {
  subnetIds: ['subnet-0b', 'subnet-0c'],
  dnsSupport: true,
  securityGroupReferencing: false,
  ipv6Support: false,
  applianceModeSupport: true,
};
const OPTION_VALUES = {
  DnsSupport: 'enable',
  SecurityGroupReferencingSupport: 'disable',
  Ipv6Support: 'disable',
  ApplianceModeSupport: 'enable',
};

function call(path: string, method?: string, body?: unknown) {
  return callRoutes(createTransitGatewayAttachmentsRoutes(createTestContext()), path, method, body);
}

function mockAttachment(attachment: TransitGatewayAttachment): void {
  ec2Mock
    .on(DescribeTransitGatewayAttachmentsCommand)
    .resolves({ TransitGatewayAttachments: [attachment] });
  ec2Mock.on(DescribeTransitGatewayVpcAttachmentsCommand).resolves({
    TransitGatewayVpcAttachments: [
      { SubnetIds: ['subnet-0a', 'subnet-0b'], Options: { DnsSupport: 'enable' } },
    ],
  });
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('/api/vpc/transit-gateway-attachments', () => {
  it('should show a VPC attachment with its association and its options', async () => {
    // Arrange
    mockAttachment(VPC_ATTACHMENT);

    // Act
    const response = await call(`/${ATTACHMENT_ID}`);

    // Assert
    expect(response.body).toMatchObject({
      transitGatewayAttachment: {
        attachmentId: ATTACHMENT_ID,
        resourceId: 'vpc-0abc',
        associationRouteTableId: 'tgw-rtb-0abc',
        associationState: 'associated',
        vpcSettings: {
          subnetIds: ['subnet-0a', 'subnet-0b'],
          dnsSupport: true,
          ipv6Support: false,
        },
      },
    });
  });

  it('should attach a VPC', async () => {
    // Arrange
    mockAttachment(VPC_ATTACHMENT);
    ec2Mock.on(CreateTransitGatewayVpcAttachmentCommand).resolves({
      TransitGatewayVpcAttachment: { TransitGatewayAttachmentId: ATTACHMENT_ID },
    });

    // Act
    const response = await call('/', 'POST', {
      ...SETTINGS,
      transitGatewayId: 'tgw-0abc',
      vpcId: 'vpc-0abc',
    });

    // Assert
    expect(response.status).toBe(201);
    expect(
      ec2Mock.commandCalls(CreateTransitGatewayVpcAttachmentCommand)[0]?.args[0].input,
    ).toMatchObject({
      TransitGatewayId: 'tgw-0abc',
      VpcId: 'vpc-0abc',
      SubnetIds: SETTINGS.subnetIds,
      Options: OPTION_VALUES,
    });
  });

  it('should add and remove only the subnets that changed', async () => {
    // Arrange
    mockAttachment(VPC_ATTACHMENT);
    ec2Mock.on(ModifyTransitGatewayVpcAttachmentCommand).resolves({});

    // Act
    const response = await call(`/${ATTACHMENT_ID}`, 'PATCH', {
      ...SETTINGS,
      subnetIds: { add: ['subnet-0b', 'subnet-0c'], remove: ['subnet-0a'] },
    });

    // Assert
    expect(response.status).toBe(204);
    expect(
      ec2Mock.commandCalls(ModifyTransitGatewayVpcAttachmentCommand)[0]?.args[0].input,
    ).toEqual({
      TransitGatewayAttachmentId: ATTACHMENT_ID,
      AddSubnetIds: ['subnet-0c'],
      RemoveSubnetIds: ['subnet-0a'],
      Options: OPTION_VALUES,
    });
  });

  it('should send only the settings it gets', async () => {
    // Arrange
    mockAttachment(VPC_ATTACHMENT);
    ec2Mock.on(ModifyTransitGatewayVpcAttachmentCommand).resolves({});

    // Act
    await call(`/${ATTACHMENT_ID}`, 'PATCH', { applianceModeSupport: true });

    // Assert
    expect(
      ec2Mock.commandCalls(ModifyTransitGatewayVpcAttachmentCommand)[0]?.args[0].input,
    ).toEqual({
      TransitGatewayAttachmentId: ATTACHMENT_ID,
      Options: { ApplianceModeSupport: 'enable' },
    });
  });

  it('should refuse IPv6 support for a VPC without an IPv6 block', async () => {
    // Arrange
    mockAttachment(VPC_ATTACHMENT);
    ec2Mock.on(DescribeVpcsCommand).resolves({
      Vpcs: [
        {
          VpcId: 'vpc-0abc',
          Ipv6CidrBlockAssociationSet: [{ Ipv6CidrBlockState: { State: 'disassociated' } }],
        },
      ],
    });

    // Act
    const created = await call('/', 'POST', {
      ...SETTINGS,
      ipv6Support: true,
      transitGatewayId: 'tgw-0abc',
      vpcId: 'vpc-0abc',
    });
    const changed = await call(`/${ATTACHMENT_ID}`, 'PATCH', { ipv6Support: true });

    // Assert
    const refusal = {
      status: 400,
      body: {
        error: {
          message: 'IPv6 support needs an IPv6 CIDR block, and the VPC vpc-0abc has none.',
        },
      },
    };
    expect(created).toMatchObject(refusal);
    expect(changed).toMatchObject(refusal);
    expect(ec2Mock.commandCalls(CreateTransitGatewayVpcAttachmentCommand)).toHaveLength(0);
    expect(ec2Mock.commandCalls(ModifyTransitGatewayVpcAttachmentCommand)).toHaveLength(0);
  });

  it('should send nothing when the subnets were changed the same way elsewhere', async () => {
    // Arrange
    mockAttachment(VPC_ATTACHMENT);

    // Act
    const response = await call(`/${ATTACHMENT_ID}`, 'PATCH', {
      subnetIds: { add: ['subnet-0b'], remove: ['subnet-0c'] },
    });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(ModifyTransitGatewayVpcAttachmentCommand)).toHaveLength(0);
  });

  it('should refuse to keep an attachment without a subnet', async () => {
    // Arrange
    mockAttachment(VPC_ATTACHMENT);

    // Act
    const response = await call(`/${ATTACHMENT_ID}`, 'PATCH', {
      ...SETTINGS,
      subnetIds: { add: [], remove: ['subnet-0a', 'subnet-0b'] },
    });

    // Assert
    expect(response.status).toBe(400);
    expect(ec2Mock.commandCalls(ModifyTransitGatewayVpcAttachmentCommand)).toHaveLength(0);
  });

  it('should not delete an attachment of another type', async () => {
    // Arrange
    mockAttachment({ ...VPC_ATTACHMENT, ResourceType: 'peering', ResourceId: 'tgw-0def' });

    // Act
    const response = await call(`/${ATTACHMENT_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(409);
    expect(ec2Mock.commandCalls(DeleteTransitGatewayVpcAttachmentCommand)).toHaveLength(0);
  });
});
