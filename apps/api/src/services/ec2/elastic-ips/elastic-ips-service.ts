import {
  type Address,
  type AddressAttribute,
  type AddressTransfer,
  AllocateAddressCommand,
  AssociateAddressCommand,
  DescribeAddressesCommand,
  DisableAddressTransferCommand,
  DisassociateAddressCommand,
  type EC2Client,
  EnableAddressTransferCommand,
  ModifyAddressAttributeCommand,
  paginateDescribeAddressesAttribute,
  paginateDescribeAddressTransfers,
  paginateDescribeNatGateways,
  ReleaseAddressCommand,
  ResetAddressAttributeCommand,
} from '@aws-sdk/client-ec2';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { type Ec2Tag, nameFromTags, toTags } from '../ec2-mappers.js';
import { ec2Error, toTagSpecifications } from '../security-groups/network-security-helpers.js';

/** EC2 answers 400 for a missing allocation; the error mapper makes the NotFound name a 404. */
const HTTP_BAD_REQUEST = 400;
const PENDING_TRANSFER = 'pending';
const DELETED_NAT_GATEWAY = 'deleted';

/** The offer to move an address to another account. */
export interface ElasticIpTransfer {
  accountId: string;
  /** "pending", "accepted" or "disabled". */
  status: string;
  /** ISO time until which the other account can accept. */
  expiresAt: string | null;
}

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
  /** The domain name of the reverse DNS record, with the trailing dot EC2 adds. */
  reverseDnsRecord: string | null;
  /** "PENDING" while a change of the record is being applied. */
  reverseDnsUpdateStatus: string | null;
  transfer: ElasticIpTransfer | null;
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

function toElasticIpTransfer(transfer: AddressTransfer): ElasticIpTransfer {
  return {
    accountId: transfer.TransferAccountId ?? '',
    status: transfer.AddressTransferStatus ?? '',
    expiresAt: transfer.TransferOfferExpirationTimestamp?.toISOString() ?? null,
  };
}

export function toElasticIpSummary(
  address: Address,
  attribute?: AddressAttribute,
  transfer?: AddressTransfer,
): ElasticIpSummary {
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
    reverseDnsRecord: attribute?.PtrRecord ?? null,
    reverseDnsUpdateStatus: attribute?.PtrRecordUpdate?.Status ?? null,
    transfer: transfer ? toElasticIpTransfer(transfer) : null,
    tags: toTags(address.Tags),
  };
}

export function createElasticIpsService(getClient: () => EC2Client) {
  /** Only addresses with a reverse DNS record, or a change of one, are listed. */
  async function readReverseDns(allocationIds?: string[]): Promise<Map<string, AddressAttribute>> {
    const attributes = new Map<string, AddressAttribute>();
    const pages = paginateDescribeAddressesAttribute(
      { client: getClient() },
      { Attribute: 'domain-name', AllocationIds: allocationIds },
    );
    for await (const page of pages) {
      for (const attribute of page.Addresses ?? []) {
        attributes.set(attribute.AllocationId ?? '', attribute);
      }
    }
    return attributes;
  }

  async function readTransfers(allocationIds?: string[]): Promise<Map<string, AddressTransfer>> {
    const transfers = new Map<string, AddressTransfer>();
    const pages = paginateDescribeAddressTransfers(
      { client: getClient() },
      { AllocationIds: allocationIds },
    );
    for await (const page of pages) {
      for (const transfer of page.AddressTransfers ?? []) {
        transfers.set(transfer.AllocationId ?? '', transfer);
      }
    }
    return transfers;
  }

  /** DescribeAddresses has no paging: it always returns every address. */
  async function listAddresses(): Promise<ElasticIpSummary[]> {
    const [response, attributes, transfers] = await Promise.all([
      getClient().send(new DescribeAddressesCommand({})),
      readReverseDns(),
      readTransfers(),
    ]);
    return (response.Addresses ?? []).map((address) =>
      toElasticIpSummary(
        address,
        attributes.get(address.AllocationId ?? ''),
        transfers.get(address.AllocationId ?? ''),
      ),
    );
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
    // Asked after the address is known to exist, so a missing one gives a single plain error
    const [attributes, transfers] = await Promise.all([
      readReverseDns([allocationId]),
      readTransfers([allocationId]),
    ]);
    return toElasticIpSummary(address, attributes.get(allocationId), transfers.get(allocationId));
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

  /**
   * EC2 never takes an address away from a NAT gateway. The emulator does, and the gateway goes on
   * as if it still had the address.
   */
  async function refuseNatGatewayAddress(associationId: string): Promise<void> {
    for await (const page of paginateDescribeNatGateways({ client: getClient() }, {})) {
      for (const { NatGatewayId, State, NatGatewayAddresses } of page.NatGateways ?? []) {
        const address = NatGatewayAddresses?.find((item) => item.AssociationId === associationId);
        if (!address || State === DELETED_NAT_GATEWAY) continue;
        const wayOut = address.IsPrimary
          ? 'Delete the NAT gateway to free it.'
          : 'Remove it from the secondary addresses of the NAT gateway.';
        throw ec2Error(
          'InvalidIPAddress.InUse',
          `The NAT gateway ${NatGatewayId} uses the address ${address.PublicIp}. ${wayOut}`,
          HTTP_BAD_REQUEST,
        );
      }
    }
  }

  async function associateAddress(
    allocationId: string,
    input: AssociateAddressInput,
  ): Promise<{ associationId: string }> {
    if (input.allowReassociation) {
      const { associationId } = await getAddress(allocationId);
      if (associationId) await refuseNatGatewayAddress(associationId);
    }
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
    await refuseNatGatewayAddress(associationId);
    await getClient().send(new DisassociateAddressCommand({ AssociationId: associationId }));
  }

  /** Null removes the record. */
  async function updateReverseDns(allocationId: string, domainName: string | null): Promise<void> {
    if (domainName === null) {
      await getClient().send(
        new ResetAddressAttributeCommand({ AllocationId: allocationId, Attribute: 'domain-name' }),
      );
      return;
    }
    await getClient().send(
      new ModifyAddressAttributeCommand({ AllocationId: allocationId, DomainName: domainName }),
    );
  }

  /** EC2 replaces an offer that is still open, so one that was made elsewhere is kept here. */
  async function enableTransfer(allocationId: string, accountId: string): Promise<void> {
    if ((await getAddress(allocationId)).transfer?.status === PENDING_TRANSFER) {
      throw changedSinceOpenedError(`The transfer of ${allocationId}`);
    }
    await getClient().send(
      new EnableAddressTransferCommand({
        AllocationId: allocationId,
        TransferAccountId: accountId,
      }),
    );
  }

  async function disableTransfer(allocationId: string): Promise<void> {
    await getClient().send(new DisableAddressTransferCommand({ AllocationId: allocationId }));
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
    updateReverseDns,
    enableTransfer,
    disableTransfer,
    releaseAddress,
  };
}

export type ElasticIpsService = ReturnType<typeof createElasticIpsService>;
