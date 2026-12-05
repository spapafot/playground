import {
  type Address,
  AllocateAddressCommand,
  AssociateAddressCommand,
  DescribeAddressesCommand,
  DisassociateAddressCommand,
  type EC2Client,
  ReleaseAddressCommand,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toTags } from '../ec2-mappers.js';
import { ec2Error, toTagSpecifications } from '../security-groups/network-security-helpers.js';

/** EC2 answers 400 for a missing allocation; the error mapper makes the NotFound name a 404. */
const HTTP_BAD_REQUEST = 400;

export interface ElasticIpSummary {
  allocationId: string;
  publicIp: string;
  /** The "Name" tag, or null. */
  name: string | null;
  /** "vpc" for every address the emulator allocates. */
  domain: string | null;
  associationId: string | null;
  instanceId: string | null;
  networkInterfaceId: string | null;
  networkInterfaceOwnerId: string | null;
  privateIpAddress: string | null;
  networkBorderGroup: string | null;
  publicIpv4Pool: string | null;
  tags: Ec2Tag[];
}

export interface AllocateAddressInput {
  networkBorderGroup?: string;
  tags: Ec2Tag[];
}

/** Exactly one target: an instance or a network interface. */
export interface AssociateAddressInput {
  instanceId?: string;
  networkInterfaceId?: string;
  privateIpAddress?: string;
  allowReassociation: boolean;
}

export function toElasticIpSummary(address: Address): ElasticIpSummary {
  return {
    allocationId: address.AllocationId ?? '',
    publicIp: address.PublicIp ?? '',
    name: nameFromTags(address.Tags),
    domain: address.Domain ?? null,
    associationId: address.AssociationId ?? null,
    instanceId: address.InstanceId || null,
    networkInterfaceId: address.NetworkInterfaceId ?? null,
    networkInterfaceOwnerId: address.NetworkInterfaceOwnerId ?? null,
    privateIpAddress: address.PrivateIpAddress ?? null,
    networkBorderGroup: address.NetworkBorderGroup ?? null,
    publicIpv4Pool: address.PublicIpv4Pool ?? null,
    tags: toTags(address.Tags),
  };
}

export function createElasticIpsService(getClient: () => EC2Client) {
  /** DescribeAddresses has no paging: it always returns every address. */
  async function listAddresses(): Promise<ElasticIpSummary[]> {
    const response = await getClient().send(new DescribeAddressesCommand({}));
    return (response.Addresses ?? []).map(toElasticIpSummary);
  }

  async function getAddress(allocationId: string): Promise<ElasticIpSummary> {
    const response = await getClient().send(
      new DescribeAddressesCommand({ AllocationIds: [allocationId] }),
    );
    const address = response.Addresses?.[0];
    if (!address) {
      throw ec2Error(
        'InvalidAllocationID.NotFound',
        `The allocation ID '${allocationId}' does not exist`,
        HTTP_BAD_REQUEST,
      );
    }
    return toElasticIpSummary(address);
  }

  async function allocateAddress(
    input: AllocateAddressInput,
  ): Promise<{ allocationId: string; publicIp: string }> {
    const response = await getClient().send(
      new AllocateAddressCommand({
        Domain: 'vpc',
        NetworkBorderGroup: input.networkBorderGroup,
        TagSpecifications: toTagSpecifications('elastic-ip', input.tags),
      }),
    );
    return { allocationId: response.AllocationId ?? '', publicIp: response.PublicIp ?? '' };
  }

  async function associateAddress(
    allocationId: string,
    input: AssociateAddressInput,
  ): Promise<{ associationId: string }> {
    const response = await getClient().send(
      new AssociateAddressCommand({
        AllocationId: allocationId,
        InstanceId: input.instanceId,
        NetworkInterfaceId: input.networkInterfaceId,
        PrivateIpAddress: input.privateIpAddress,
        AllowReassociation: input.allowReassociation,
      }),
    );
    return { associationId: response.AssociationId ?? '' };
  }

  async function disassociateAddress(associationId: string): Promise<void> {
    await getClient().send(new DisassociateAddressCommand({ AssociationId: associationId }));
  }

  async function releaseAddress(allocationId: string): Promise<void> {
    await getClient().send(new ReleaseAddressCommand({ AllocationId: allocationId }));
  }

  return {
    listAddresses,
    getAddress,
    allocateAddress,
    associateAddress,
    disassociateAddress,
    releaseAddress,
  };
}

export type ElasticIpsService = ReturnType<typeof createElasticIpsService>;
