import {
  AssignPrivateNatGatewayAddressCommand,
  AssociateNatGatewayAddressCommand,
  CreateNatGatewayCommand,
  DeleteNatGatewayCommand,
  DescribeNatGatewaysCommand,
  DisassociateNatGatewayAddressCommand,
  type EC2Client,
  type NatGateway,
  type NatGatewayAddress,
  paginateDescribeNatGateways,
  UnassignPrivateNatGatewayAddressCommand,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toIsoTime, toTags } from '../../ec2/ec2-mappers.js';
import { notFoundError } from '../vpc-errors.js';
import { collect } from '../vpc-pages.js';
import { nameTagSpecifications } from '../vpc-tags.js';

export type NatConnectivityType = 'public' | 'private';

export interface NatGatewayAddressSummary {
  isPrimary: boolean;
  /** Only addresses of a public gateway have an Elastic IP with its association. */
  allocationId: string | null;
  associationId: string | null;
  publicIp: string | null;
  privateIp: string | null;
  networkInterfaceId: string | null;
  /** For example "succeeded" or "disassociating". */
  status: string | null;
  failureMessage: string | null;
}

export interface NatGatewaySummary {
  natGatewayId: string;
  name: string | null;
  connectivityType: string | null;
  state: string | null;
  failureMessage: string | null;
  vpcId: string | null;
  subnetId: string | null;
  createdAt: string | null;
  deletedAt: string | null;
  /** The primary address first. */
  addresses: NatGatewayAddressSummary[];
  tags: Ec2Tag[];
}

function toAddress(address: NatGatewayAddress): NatGatewayAddressSummary {
  return {
    isPrimary: address.IsPrimary ?? false,
    allocationId: address.AllocationId ?? null,
    associationId: address.AssociationId ?? null,
    publicIp: address.PublicIp ?? null,
    privateIp: address.PrivateIp ?? null,
    networkInterfaceId: address.NetworkInterfaceId ?? null,
    status: address.Status ?? null,
    failureMessage: address.FailureMessage ?? null,
  };
}

export function toNatGatewaySummary(gateway: NatGateway): NatGatewaySummary {
  const addresses = (gateway.NatGatewayAddresses ?? []).map(toAddress);
  return {
    natGatewayId: gateway.NatGatewayId ?? '',
    name: nameFromTags(gateway.Tags),
    connectivityType: gateway.ConnectivityType ?? null,
    state: gateway.State ?? null,
    failureMessage: gateway.FailureMessage ?? null,
    vpcId: gateway.VpcId ?? null,
    subnetId: gateway.SubnetId ?? null,
    createdAt: toIsoTime(gateway.CreateTime),
    deletedAt: toIsoTime(gateway.DeleteTime),
    addresses: addresses.toSorted((a, b) => Number(b.isPrimary) - Number(a.isPrimary)),
    tags: toTags(gateway.Tags),
  };
}

/** Every NAT gateway, the deleted ones the emulator still lists included, as the console does. */
export async function listNatGateways(client: EC2Client): Promise<NatGatewaySummary[]> {
  const gateways = await collect(
    paginateDescribeNatGateways({ client }, {}),
    (page) => page.NatGateways,
  );
  return gateways.map(toNatGatewaySummary);
}

export async function getNatGateway(
  client: EC2Client,
  natGatewayId: string,
): Promise<NatGatewaySummary> {
  const output = await client.send(
    new DescribeNatGatewaysCommand({ NatGatewayIds: [natGatewayId] }),
  );
  const gateway = output.NatGateways?.[0];
  if (!gateway) throw notFoundError('NatGatewayNotFound', 'NAT gateway', natGatewayId);
  return toNatGatewaySummary(gateway);
}

export interface CreateNatGatewayInput {
  name?: string;
  subnetId: string;
  connectivityType: NatConnectivityType;
  /** The Elastic IP of a public gateway. */
  allocationId?: string;
  secondaryAllocationIds: string[];
  /** A private gateway's address in the subnet; the emulator picks one when it is left out. */
  privateIpAddress?: string;
  tags: Ec2Tag[];
}

export async function createNatGateway(
  client: EC2Client,
  input: CreateNatGatewayInput,
): Promise<NatGatewaySummary> {
  const output = await client.send(
    new CreateNatGatewayCommand({
      SubnetId: input.subnetId,
      ConnectivityType: input.connectivityType,
      AllocationId: input.allocationId,
      SecondaryAllocationIds:
        input.secondaryAllocationIds.length > 0 ? input.secondaryAllocationIds : undefined,
      PrivateIpAddress: input.privateIpAddress,
      TagSpecifications: nameTagSpecifications('natgateway', input.name, input.tags),
    }),
  );
  if (!output.NatGateway) throw new Error('CreateNatGateway returned no NAT gateway.');
  return toNatGatewaySummary(output.NatGateway);
}

export async function deleteNatGateway(client: EC2Client, natGatewayId: string): Promise<void> {
  await client.send(new DeleteNatGatewayCommand({ NatGatewayId: natGatewayId }));
}

/** Elastic IPs for a public gateway; addresses of the subnet, or how many, for a private one. */
export type AddSecondaryAddressesInput =
  | { allocationIds: string[] }
  | { privateIpAddresses: string[] }
  | { privateIpAddressCount: number };

export async function addSecondaryAddresses(
  client: EC2Client,
  natGatewayId: string,
  input: AddSecondaryAddressesInput,
): Promise<void> {
  if ('allocationIds' in input) {
    await client.send(
      new AssociateNatGatewayAddressCommand({
        NatGatewayId: natGatewayId,
        AllocationIds: input.allocationIds,
      }),
    );
    return;
  }
  await client.send(
    new AssignPrivateNatGatewayAddressCommand({
      NatGatewayId: natGatewayId,
      PrivateIpAddresses: 'privateIpAddresses' in input ? input.privateIpAddresses : undefined,
      PrivateIpAddressCount:
        'privateIpAddressCount' in input ? input.privateIpAddressCount : undefined,
    }),
  );
}

export type RemoveSecondaryAddressesInput = (
  { associationIds: string[] } | { privateIpAddresses: string[] }
) & {
  /** How long existing connections may go on; AWS waits 350 seconds when it is left out. */
  maxDrainDurationSeconds?: number;
};

export async function removeSecondaryAddresses(
  client: EC2Client,
  natGatewayId: string,
  input: RemoveSecondaryAddressesInput,
): Promise<void> {
  if ('associationIds' in input) {
    await client.send(
      new DisassociateNatGatewayAddressCommand({
        NatGatewayId: natGatewayId,
        AssociationIds: input.associationIds,
        MaxDrainDurationSeconds: input.maxDrainDurationSeconds,
      }),
    );
    return;
  }
  await client.send(
    new UnassignPrivateNatGatewayAddressCommand({
      NatGatewayId: natGatewayId,
      PrivateIpAddresses: input.privateIpAddresses,
      MaxDrainDurationSeconds: input.maxDrainDurationSeconds,
    }),
  );
}
