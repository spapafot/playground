import { DescribeVpcsCommand, type EC2Client } from '@aws-sdk/client-ec2';
import { invalidInputError, notFoundError } from '../vpc-errors.js';
import { isActiveCidrState } from '../vpc-cidrs.js';
import { cidrsOverlap } from '../vpc-workflows/workflow-cidr.js';

/** The IPv4 CIDR blocks of a VPC. */
export async function listVpcCidrBlocks(client: EC2Client, vpcId: string): Promise<string[]> {
  const { Vpcs } = await client.send(new DescribeVpcsCommand({ VpcIds: [vpcId] }));
  const vpc = Vpcs?.[0];
  if (!vpc) throw notFoundError('InvalidVpcID.NotFound', 'VPC', vpcId);
  return (vpc.CidrBlockAssociationSet ?? [])
    .filter((association) => isActiveCidrState(association.CidrBlockState?.State))
    .map((association) => association.CidrBlock ?? '');
}

/** AWS refuses client addresses that are also addresses of the VPC; the emulator takes them. */
export async function assertClientCidrFitsVpc(
  client: EC2Client,
  clientCidrBlock: string,
  vpcId: string,
): Promise<void> {
  const overlap = (await listVpcCidrBlocks(client, vpcId)).find((block) =>
    cidrsOverlap(clientCidrBlock, block),
  );
  if (overlap) {
    throw invalidInputError(
      `The client CIDR block ${clientCidrBlock} overlaps with ${overlap} of the VPC.`,
    );
  }
}
