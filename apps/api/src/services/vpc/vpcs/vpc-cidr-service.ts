import {
  AssociateVpcCidrBlockCommand,
  DisassociateVpcCidrBlockCommand,
  type EC2Client,
} from '@aws-sdk/client-ec2';
import { notFoundError } from '../vpc-errors.js';
import { describeVpc, toIpv4CidrBlocks, toIpv6CidrBlocks } from './vpcs-service.js';

export type AddVpcCidrBlockInput = { ipVersion: 'ipv4'; cidrBlock: string } | { ipVersion: 'ipv6' };

export interface AddedCidrBlock {
  associationId: string;
  cidrBlock: string;
}

/** Edit CIDRs: a secondary IPv4 block, or another Amazon-provided IPv6 block. */
export async function addVpcCidrBlock(
  client: EC2Client,
  vpcId: string,
  input: AddVpcCidrBlockInput,
): Promise<AddedCidrBlock> {
  const output = await client.send(
    new AssociateVpcCidrBlockCommand({
      VpcId: vpcId,
      ...(input.ipVersion === 'ipv4'
        ? { CidrBlock: input.cidrBlock }
        : {
            AmazonProvidedIpv6CidrBlock: true,
            // EC2 falls back to the Region; the emulator leaves the group empty without it
            Ipv6CidrBlockNetworkBorderGroup: await client.config.region(),
          }),
    }),
  );
  const { CidrBlockAssociation: ipv4, Ipv6CidrBlockAssociation: ipv6 } = output;
  return {
    associationId: ipv4?.AssociationId ?? ipv6?.AssociationId ?? '',
    cidrBlock: ipv4?.CidrBlock ?? ipv6?.Ipv6CidrBlock ?? '',
  };
}

/** DisassociateVpcCidrBlock takes no VPC ID, so the block is looked up in this VPC first. */
export async function removeVpcCidrBlock(
  client: EC2Client,
  vpcId: string,
  associationId: string,
): Promise<void> {
  const vpc = await describeVpc(client, vpcId);
  const blocks = [...toIpv4CidrBlocks(vpc), ...toIpv6CidrBlocks(vpc)];
  if (!blocks.some((block) => block.associationId === associationId)) {
    throw notFoundError(
      'InvalidVpcCidrBlockAssociationID.NotFound',
      'CIDR block association',
      associationId,
    );
  }
  await client.send(new DisassociateVpcCidrBlockCommand({ AssociationId: associationId }));
}
