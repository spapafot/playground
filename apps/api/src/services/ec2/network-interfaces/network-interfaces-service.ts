import {
  AssignIpv6AddressesCommand,
  AssignPrivateIpAddressesCommand,
  AssociateAddressCommand,
  AttachNetworkInterfaceCommand,
  type ConnectionTrackingSpecificationRequest,
  CreateNetworkInterfaceCommand,
  DeleteNetworkInterfaceCommand,
  DescribeAddressesCommand,
  DescribeInstancesCommand,
  DescribeNetworkInterfacesCommand,
  DetachNetworkInterfaceCommand,
  DisassociateAddressCommand,
  type EC2Client,
  type PublicIpDnsOption,
  type Instance,
  ModifyNetworkInterfaceAttributeCommand,
  ModifyPublicIpDnsNameOptionsCommand,
  type NetworkInterface,
  type NetworkInterfaceCreationType,
  UnassignIpv6AddressesCommand,
  UnassignPrivateIpAddressesCommand,
  paginateDescribeInstances,
  paginateDescribeNetworkInterfaces,
} from '@aws-sdk/client-ec2';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { type Ec2Tag, nameFromTags, toIsoTime, toTags } from '../ec2-mappers.js';
import { setPrimarySourceDestCheck } from '../instances/source-dest-check.js';
import { applyListEdit } from '../../shared/loaded-state.js';
import { withReportedRollback } from '../../shared/reported-rollback.js';
import { ec2Error, toTagSpecifications } from '../security-groups/network-security-helpers.js';

/** EC2 answers 400 for missing resources and wrong states; the mapper keys on the names. */
const HTTP_BAD_REQUEST = 400;
/** The states in which an instance can take an interface or an Elastic IP address. */
const LIVE_INSTANCE_STATES = ['pending', 'running', 'stopping', 'stopped'];
const STANDARD_INTERFACE_TYPE = 'interface';
/** One interface holds this many IPv6 addresses, and as many prefixes, whatever its type. */
const MAX_IPV6_ITEMS = 50;
/** An interface has as many private addresses as its instance type allows. */
const ADDRESS_LIMIT_ERROR = 'PrivateIpAddressLimitExceeded';

export type CreatableInterfaceType = 'interface' | 'efa' | 'efa-only';

export interface NetworkInterfaceGroup {
  groupId: string;
  groupName: string;
}

export interface NetworkInterfaceAttachment {
  attachmentId: string;
  instanceId: string | null;
  deviceIndex: number | null;
  status: string | null;
  deleteOnTermination: boolean;
  attachTime: string | null;
  enaExpress: boolean;
  enaExpressUdp: boolean;
  /** null while the interface has the default number of the instance type. */
  enaQueueCount: number | null;
}

/** Seconds until EC2 forgets an idle connection; null while the default applies. */
export interface IdleTimeouts {
  tcpEstablished: number | null;
  udpStream: number | null;
  udp: number | null;
}

/** Prefixes that EC2 picks from the subnet, or named ones. */
export type PrefixAssignment = { count: number } | { prefixes: string[] };

/** IPv6 addresses for a new interface: a number that EC2 picks, or the ones the user names. */
export type AddressAssignment = { count: number } | { addresses: string[] };

export interface NetworkInterfaceSummary {
  networkInterfaceId: string;
  /** The "Name" tag, or null. */
  name: string | null;
  description: string;
  interfaceType: string | null;
  status: string | null;
  subnetId: string | null;
  vpcId: string | null;
  availabilityZone: string | null;
  groups: NetworkInterfaceGroup[];
  attachment: NetworkInterfaceAttachment | null;
  macAddress: string | null;
  privateIpAddress: string | null;
  privateDnsName: string | null;
  secondaryPrivateIpAddresses: string[];
  publicIp: string | null;
  publicDnsName: string | null;
  /** For example "public-ipv4-dns-name"; null until one is chosen. */
  publicHostnameType: string | null;
  /** The Elastic IP address allocation when the public address is one. */
  allocationId: string | null;
  /** Set with the allocation: what "Disassociate" names. */
  associationId: string | null;
  ipv6Addresses: string[];
  ipv4Prefixes: string[];
  ipv6Prefixes: string[];
  idleTimeouts: IdleTimeouts;
  ownerId: string | null;
  requesterManaged: boolean;
  sourceDestCheck: boolean;
  tags: Ec2Tag[];
}

/** What the attach and associate forms need to offer an instance. */
export interface InstanceOption {
  instanceId: string;
  name: string | null;
  state: string | null;
  instanceType: string | null;
  availabilityZone: string | null;
  vpcId: string | null;
  /** The private addresses of the primary network interface, primary first. */
  privateIpAddresses: string[];
}

export interface CreateNetworkInterfaceInput {
  subnetId: string;
  description?: string;
  interfaceType: CreatableInterfaceType;
  privateIpAddress?: string;
  ipv6Addresses?: AddressAssignment;
  ipv4Prefixes?: PrefixAssignment;
  ipv6Prefixes?: PrefixAssignment;
  idleTimeouts?: IdleTimeoutChange;
  groupIds: string[];
  tags: Ec2Tag[];
}

/** The emulator resets a timeout that is left out, so a change names every one that is set. */
export interface IdleTimeoutChange {
  tcpEstablished?: number;
  udpStream?: number;
  udp?: number;
}

/** One attribute per request, as ModifyNetworkInterfaceAttribute takes them. */
export type NetworkInterfaceChange =
  | { description: string }
  | { sourceDestCheck: boolean }
  /** loadedGroupIds are the groups that the page showed: groups added elsewhere stay. */
  | { groupIds: string[]; loadedGroupIds: string[] }
  | { deleteOnTermination: boolean }
  | { idleTimeouts: IdleTimeoutChange }
  | { enaExpress: { enabled: boolean; udpEnabled: boolean } }
  /** null goes back to the default of the instance type. */
  | { enaQueueCount: number | null }
  | { publicHostnameType: PublicIpDnsOption };

/**
 * The addresses to take away and to add: secondary private IPv4 addresses and IPv6 addresses.
 */
export interface IpAddressChange {
  unassignIpv4: string[];
  assignIpv4: string[];
  /** How many IPv4 addresses EC2 picks from the subnet, on top of the named ones. */
  assignIpv4Count: number;
  unassignIpv6: string[];
  assignIpv6: string[];
  assignIpv6Count: number;
  /** Takes an address over from another network interface that holds it. */
  allowReassignment: boolean;
}

/** The IPv6 prefixes to take away and to add. */
export interface Ipv6PrefixChange {
  unassign: string[];
  assign?: PrefixAssignment;
}

/** Who holds a private IPv4 address, and the Elastic IP address that is associated with it. */
interface AddressHolder {
  networkInterfaceId: string;
  allocationId: string | null;
}

export function toNetworkInterfaceSummary(
  networkInterface: NetworkInterface,
): NetworkInterfaceSummary {
  const attachment = networkInterface.Attachment;
  const privateAddresses = networkInterface.PrivateIpAddresses ?? [];
  return {
    networkInterfaceId: networkInterface.NetworkInterfaceId ?? '',
    name: nameFromTags(networkInterface.TagSet),
    description: networkInterface.Description ?? '',
    interfaceType: networkInterface.InterfaceType ?? null,
    status: networkInterface.Status ?? null,
    subnetId: networkInterface.SubnetId ?? null,
    vpcId: networkInterface.VpcId ?? null,
    availabilityZone: networkInterface.AvailabilityZone ?? null,
    groups: (networkInterface.Groups ?? []).map((group) => ({
      groupId: group.GroupId ?? '',
      groupName: group.GroupName ?? '',
    })),
    attachment: attachment?.AttachmentId
      ? {
          attachmentId: attachment.AttachmentId,
          instanceId: attachment.InstanceId ?? null,
          deviceIndex: attachment.DeviceIndex ?? null,
          status: attachment.Status ?? null,
          deleteOnTermination: attachment.DeleteOnTermination ?? false,
          attachTime: toIsoTime(attachment.AttachTime),
          enaExpress: attachment.EnaSrdSpecification?.EnaSrdEnabled ?? false,
          enaExpressUdp:
            attachment.EnaSrdSpecification?.EnaSrdUdpSpecification?.EnaSrdUdpEnabled ?? false,
          enaQueueCount: attachment.EnaQueueCount ?? null,
        }
      : null,
    macAddress: networkInterface.MacAddress ?? null,
    privateIpAddress: networkInterface.PrivateIpAddress ?? null,
    privateDnsName: networkInterface.PrivateDnsName ?? null,
    secondaryPrivateIpAddresses: privateAddresses
      .filter((address) => !address.Primary && address.PrivateIpAddress)
      .map((address) => address.PrivateIpAddress ?? ''),
    publicIp: networkInterface.Association?.PublicIp ?? null,
    publicDnsName: networkInterface.Association?.PublicDnsName ?? null,
    publicHostnameType: networkInterface.PublicIpDnsNameOptions?.DnsHostnameType ?? null,
    allocationId: networkInterface.Association?.AllocationId ?? null,
    associationId: networkInterface.Association?.AssociationId ?? null,
    ipv6Addresses: (networkInterface.Ipv6Addresses ?? []).flatMap(
      (address) => address.Ipv6Address ?? [],
    ),
    ipv4Prefixes: (networkInterface.Ipv4Prefixes ?? []).flatMap((item) => item.Ipv4Prefix ?? []),
    ipv6Prefixes: (networkInterface.Ipv6Prefixes ?? []).flatMap((item) => item.Ipv6Prefix ?? []),
    idleTimeouts: {
      tcpEstablished:
        networkInterface.ConnectionTrackingConfiguration?.TcpEstablishedTimeout ?? null,
      udpStream: networkInterface.ConnectionTrackingConfiguration?.UdpStreamTimeout ?? null,
      udp: networkInterface.ConnectionTrackingConfiguration?.UdpTimeout ?? null,
    },
    ownerId: networkInterface.OwnerId ?? null,
    requesterManaged: networkInterface.RequesterManaged ?? false,
    sourceDestCheck: networkInterface.SourceDestCheck ?? true,
    tags: toTags(networkInterface.TagSet),
  };
}

function toConnectionTracking(
  timeouts: Partial<IdleTimeouts>,
): ConnectionTrackingSpecificationRequest {
  return {
    TcpEstablishedTimeout: timeouts.tcpEstablished ?? undefined,
    UdpStreamTimeout: timeouts.udpStream ?? undefined,
    UdpTimeout: timeouts.udp ?? undefined,
  };
}

function primaryInterfaceOf(instance: Instance) {
  return instance.NetworkInterfaces?.find(
    (networkInterface) => networkInterface.Attachment?.DeviceIndex === 0,
  );
}

function toIpv4PrefixInput(assignment: PrefixAssignment | undefined) {
  if (!assignment) return {};
  if ('count' in assignment) return { Ipv4PrefixCount: assignment.count };
  return { Ipv4Prefixes: assignment.prefixes.map((prefix) => ({ Ipv4Prefix: prefix })) };
}

function toIpv6PrefixInput(assignment: PrefixAssignment | undefined) {
  if (!assignment) return {};
  if ('count' in assignment) return { Ipv6PrefixCount: assignment.count };
  return { Ipv6Prefixes: assignment.prefixes.map((prefix) => ({ Ipv6Prefix: prefix })) };
}

function toIpv6AddressInput(assignment: AddressAssignment | undefined) {
  if (!assignment) return {};
  if ('count' in assignment) return { Ipv6AddressCount: assignment.count };
  return { Ipv6Addresses: assignment.addresses.map((address) => ({ Ipv6Address: address })) };
}

export function toInstanceOption(instance: Instance): InstanceOption {
  const primary = primaryInterfaceOf(instance);
  const addresses = [...(primary?.PrivateIpAddresses ?? [])].sort(
    (first, second) => Number(second.Primary ?? false) - Number(first.Primary ?? false),
  );
  const privateIpAddresses = addresses.flatMap((address) => address.PrivateIpAddress ?? []);
  return {
    instanceId: instance.InstanceId ?? '',
    name: nameFromTags(instance.Tags),
    state: instance.State?.Name ?? null,
    instanceType: instance.InstanceType ?? null,
    availabilityZone: instance.Placement?.AvailabilityZone ?? null,
    vpcId: instance.VpcId ?? null,
    privateIpAddresses:
      privateIpAddresses.length > 0
        ? privateIpAddresses
        : instance.PrivateIpAddress
          ? [instance.PrivateIpAddress]
          : [],
  };
}

/** The lowest device index the instance does not use yet. */
export function nextDeviceIndex(instance: Instance): number {
  const used = new Set(
    (instance.NetworkInterfaces ?? []).flatMap(
      (networkInterface) => networkInterface.Attachment?.DeviceIndex ?? [],
    ),
  );
  let index = 0;
  while (used.has(index)) index += 1;
  return index;
}

export function createNetworkInterfacesService(getClient: () => EC2Client) {
  async function listNetworkInterfaces(): Promise<NetworkInterfaceSummary[]> {
    const interfaces: NetworkInterfaceSummary[] = [];
    for await (const page of paginateDescribeNetworkInterfaces({ client: getClient() }, {})) {
      interfaces.push(...(page.NetworkInterfaces ?? []).map(toNetworkInterfaceSummary));
    }
    return interfaces;
  }

  async function getNetworkInterface(networkInterfaceId: string): Promise<NetworkInterfaceSummary> {
    const response = await getClient().send(
      new DescribeNetworkInterfacesCommand({ NetworkInterfaceIds: [networkInterfaceId] }),
    );
    const networkInterface = response.NetworkInterfaces?.[0];
    if (!networkInterface) {
      throw ec2Error(
        'InvalidNetworkInterfaceID.NotFound',
        `The networkInterface ID '${networkInterfaceId}' does not exist`,
        HTTP_BAD_REQUEST,
      );
    }
    return toNetworkInterfaceSummary(networkInterface);
  }

  async function listInstanceOptions(): Promise<InstanceOption[]> {
    const instances: InstanceOption[] = [];
    const pages = paginateDescribeInstances(
      { client: getClient() },
      { Filters: [{ Name: 'instance-state-name', Values: LIVE_INSTANCE_STATES }] },
    );
    for await (const page of pages) {
      for (const reservation of page.Reservations ?? []) {
        instances.push(...(reservation.Instances ?? []).map(toInstanceOption));
      }
    }
    return instances;
  }

  async function createNetworkInterface(
    input: CreateNetworkInterfaceInput,
  ): Promise<{ networkInterfaceId: string }> {
    const response = await getClient().send(
      new CreateNetworkInterfaceCommand({
        SubnetId: input.subnetId,
        Description: input.description || undefined,
        // ENA is the default; EC2 only takes the other types by name
        InterfaceType:
          input.interfaceType === STANDARD_INTERFACE_TYPE
            ? undefined
            : (input.interfaceType as NetworkInterfaceCreationType),
        PrivateIpAddress: input.privateIpAddress,
        ...toIpv6AddressInput(input.ipv6Addresses),
        ...toIpv4PrefixInput(input.ipv4Prefixes),
        ...toIpv6PrefixInput(input.ipv6Prefixes),
        Groups: input.groupIds.length > 0 ? input.groupIds : undefined,
        TagSpecifications: toTagSpecifications('network-interface', input.tags),
      }),
    );
    const networkInterfaceId = response.NetworkInterface?.NetworkInterfaceId ?? '';
    const { idleTimeouts } = input;
    if (idleTimeouts) {
      // The emulator refuses the timeouts in the create call, but takes them right after it
      await withReportedRollback(
        `The new network interface ${networkInterfaceId} could not be deleted again and stayed.`,
        async (onFailure) => {
          onFailure(() => deleteNetworkInterface(networkInterfaceId));
          await setIdleTimeouts(networkInterfaceId, idleTimeouts);
        },
      );
    }
    return { networkInterfaceId };
  }

  async function attachNetworkInterface(
    networkInterfaceId: string,
    instanceId: string,
  ): Promise<{ attachmentId: string }> {
    const described = await getClient().send(
      new DescribeInstancesCommand({ InstanceIds: [instanceId] }),
    );
    const instance = described.Reservations?.[0]?.Instances?.[0];
    if (!instance) {
      throw ec2Error(
        'InvalidInstanceID.NotFound',
        `The instance ID '${instanceId}' does not exist`,
        HTTP_BAD_REQUEST,
      );
    }
    const response = await getClient().send(
      new AttachNetworkInterfaceCommand({
        NetworkInterfaceId: networkInterfaceId,
        InstanceId: instanceId,
        DeviceIndex: nextDeviceIndex(instance),
      }),
    );
    return { attachmentId: response.AttachmentId ?? '' };
  }

  async function attachmentIdOf(networkInterfaceId: string): Promise<string> {
    const attachment = (await getNetworkInterface(networkInterfaceId)).attachment;
    if (!attachment) {
      throw ec2Error(
        'IncorrectState',
        `Network interface '${networkInterfaceId}' is not attached.`,
        HTTP_BAD_REQUEST,
      );
    }
    return attachment.attachmentId;
  }

  /**
   * Ends the attachment that the page showed: an interface that was moved to another instance
   * since then stays there.
   */
  async function detachNetworkInterface(attachmentId: string, force: boolean): Promise<void> {
    await getClient().send(
      new DetachNetworkInterfaceCommand({ AttachmentId: attachmentId, Force: force }),
    );
  }

  async function mergedGroupIds(
    networkInterfaceId: string,
    desired: string[],
    loaded: string[],
  ): Promise<string[]> {
    const { groups } = await getNetworkInterface(networkInterfaceId);
    const current = groups.map((group) => group.groupId);
    const groupIds = applyListEdit(current, loaded, desired);
    if (groupIds.length === 0) {
      throw changedSinceOpenedError(`The security groups of ${networkInterfaceId}`);
    }
    return groupIds;
  }

  async function setIdleTimeouts(
    networkInterfaceId: string,
    timeouts: Partial<IdleTimeouts>,
  ): Promise<void> {
    await getClient().send(
      new ModifyNetworkInterfaceAttributeCommand({
        NetworkInterfaceId: networkInterfaceId,
        ConnectionTrackingSpecification: toConnectionTracking(timeouts),
      }),
    );
  }

  async function modifyNetworkInterface(
    networkInterfaceId: string,
    change: NetworkInterfaceChange,
  ): Promise<void> {
    const target = { NetworkInterfaceId: networkInterfaceId };
    if ('publicHostnameType' in change) {
      await getClient().send(
        new ModifyPublicIpDnsNameOptionsCommand({
          ...target,
          HostnameType: change.publicHostnameType,
        }),
      );
      return;
    }
    if ('idleTimeouts' in change) {
      // The emulator resets the timeouts that a request leaves out
      const { idleTimeouts } = await getNetworkInterface(networkInterfaceId);
      await setIdleTimeouts(networkInterfaceId, {
        tcpEstablished: change.idleTimeouts.tcpEstablished ?? idleTimeouts.tcpEstablished,
        udpStream: change.idleTimeouts.udpStream ?? idleTimeouts.udpStream,
        udp: change.idleTimeouts.udp ?? idleTimeouts.udp,
      });
      return;
    }
    if ('sourceDestCheck' in change) {
      const { attachment, sourceDestCheck } = await getNetworkInterface(networkInterfaceId);
      if (attachment?.instanceId && attachment.deviceIndex === 0) {
        await setPrimarySourceDestCheck(
          getClient(),
          { instanceId: attachment.instanceId, networkInterfaceId, isEnabled: sourceDestCheck },
          change.sourceDestCheck,
        );
        return;
      }
    }
    let command: ModifyNetworkInterfaceAttributeCommand;
    if ('description' in change) {
      command = new ModifyNetworkInterfaceAttributeCommand({
        ...target,
        Description: { Value: change.description },
      });
    } else if ('sourceDestCheck' in change) {
      command = new ModifyNetworkInterfaceAttributeCommand({
        ...target,
        SourceDestCheck: { Value: change.sourceDestCheck },
      });
    } else if ('groupIds' in change) {
      command = new ModifyNetworkInterfaceAttributeCommand({
        ...target,
        Groups: await mergedGroupIds(networkInterfaceId, change.groupIds, change.loadedGroupIds),
      });
    } else if ('enaExpress' in change) {
      command = new ModifyNetworkInterfaceAttributeCommand({
        ...target,
        EnaSrdSpecification: {
          EnaSrdEnabled: change.enaExpress.enabled,
          EnaSrdUdpSpecification: { EnaSrdUdpEnabled: change.enaExpress.udpEnabled },
        },
      });
    } else if ('enaQueueCount' in change) {
      command = new ModifyNetworkInterfaceAttributeCommand({
        ...target,
        Attachment: {
          AttachmentId: await attachmentIdOf(networkInterfaceId),
          ...(change.enaQueueCount === null
            ? { DefaultEnaQueueCount: true }
            : { EnaQueueCount: change.enaQueueCount }),
        },
      });
    } else {
      command = new ModifyNetworkInterfaceAttributeCommand({
        ...target,
        Attachment: {
          AttachmentId: await attachmentIdOf(networkInterfaceId),
          DeleteOnTermination: change.deleteOnTermination,
        },
      });
    }
    await getClient().send(command);
  }

  async function assignIpv4(
    networkInterfaceId: string,
    source: { addresses: string[] } | { count: number },
    allowReassignment: boolean,
  ): Promise<string[]> {
    const response = await getClient().send(
      new AssignPrivateIpAddressesCommand({
        NetworkInterfaceId: networkInterfaceId,
        AllowReassignment: allowReassignment,
        ...('addresses' in source
          ? { PrivateIpAddresses: source.addresses }
          : { SecondaryPrivateIpAddressCount: source.count }),
      }),
    );
    return (response.AssignedPrivateIpAddresses ?? []).flatMap(
      (address) => address.PrivateIpAddress ?? [],
    );
  }

  async function assignIpv6(
    networkInterfaceId: string,
    source: { addresses: string[] } | { count: number },
  ): Promise<string[]> {
    const response = await getClient().send(
      new AssignIpv6AddressesCommand({
        NetworkInterfaceId: networkInterfaceId,
        ...('addresses' in source
          ? { Ipv6Addresses: source.addresses }
          : { Ipv6AddressCount: source.count }),
      }),
    );
    return response.AssignedIpv6Addresses ?? [];
  }

  async function unassignIpv6(networkInterfaceId: string, addresses: string[]): Promise<void> {
    await getClient().send(
      new UnassignIpv6AddressesCommand({
        NetworkInterfaceId: networkInterfaceId,
        Ipv6Addresses: addresses,
      }),
    );
  }

  /** The network interface of the subnet that holds each address now, for those in use. */
  async function findAddressHolders(
    subnetId: string | null,
    addresses: string[],
  ): Promise<Map<string, AddressHolder>> {
    const holders = new Map<string, AddressHolder>();
    if (addresses.length === 0 || !subnetId) return holders;
    const response = await getClient().send(
      new DescribeNetworkInterfacesCommand({
        Filters: [
          { Name: 'subnet-id', Values: [subnetId] },
          { Name: 'addresses.private-ip-address', Values: addresses },
        ],
      }),
    );
    for (const { NetworkInterfaceId, PrivateIpAddresses } of response.NetworkInterfaces ?? []) {
      for (const { PrivateIpAddress: address, Association } of PrivateIpAddresses ?? []) {
        if (!address || !NetworkInterfaceId) continue;
        holders.set(address, {
          networkInterfaceId: NetworkInterfaceId,
          allocationId: Association?.AllocationId ?? null,
        });
      }
    }
    return holders;
  }

  /**
   * In AWS an Elastic IP address moves with its private address. The emulator takes it off the
   * interface and keeps the association on record, and then a new one for the same address has no
   * effect. So this ends the recorded one first.
   */
  async function restoreElasticIp(
    subnetId: string | null,
    address: string,
    { networkInterfaceId, allocationId }: { networkInterfaceId: string; allocationId: string },
  ): Promise<void> {
    const holders = await findAddressHolders(subnetId, [address]);
    if (holders.get(address)?.allocationId === allocationId) return;
    const { Addresses } = await getClient().send(
      new DescribeAddressesCommand({ AllocationIds: [allocationId] }),
    );
    const recorded = Addresses?.[0];
    if (recorded?.AssociationId && recorded.PrivateIpAddress === address) {
      await getClient().send(
        new DisassociateAddressCommand({ AssociationId: recorded.AssociationId }),
      );
    }
    await getClient().send(
      new AssociateAddressCommand({
        AllocationId: allocationId,
        NetworkInterfaceId: networkInterfaceId,
        PrivateIpAddress: address,
        AllowReassociation: false,
      }),
    );
  }

  async function unassignIpv4(networkInterfaceId: string, addresses: string[]): Promise<void> {
    await getClient().send(
      new UnassignPrivateIpAddressesCommand({
        NetworkInterfaceId: networkInterfaceId,
        PrivateIpAddresses: addresses,
      }),
    );
  }

  /**
   * Applies the whole change, or none of it: EC2 takes each part in a call of its own, so a
   * refused part puts the earlier ones back. IPv4 addresses go first, because an older emulator
   * cannot take IPv6 addresses back, and removals go last, when nothing can be refused any more.
   * Only an interface at the limit of its instance type gives its addresses up earlier, to make
   * room. EC2 answers an address that the interface has already as if it was new, and an address
   * can come from another interface, so the holders from before say what an undo has to do with
   * each one.
   */
  async function changeIpAddresses(
    networkInterfaceId: string,
    change: IpAddressChange,
  ): Promise<void> {
    const { subnetId, secondaryPrivateIpAddresses, ipv6Addresses } =
      await getNetworkInterface(networkInterfaceId);
    if (
      change.unassignIpv4.some((address) => !secondaryPrivateIpAddresses.includes(address)) ||
      change.unassignIpv6.some((address) => !ipv6Addresses.includes(address))
    ) {
      throw changedSinceOpenedError(`The IP addresses of ${networkInterfaceId}`);
    }
    const holders = await findAddressHolders(subnetId, [
      ...change.assignIpv4,
      ...change.unassignIpv4,
    ]);
    const leftoverText = `Check the IP addresses of ${networkInterfaceId} before you save again.`;
    await withReportedRollback(leftoverText, async (onFailure) => {
      let hasRemoved = change.unassignIpv4.length === 0;
      const undoElasticIp = (
        address: string,
        { networkInterfaceId: id, allocationId }: AddressHolder,
      ) => {
        if (!allocationId) return;
        onFailure(
          () => restoreElasticIp(subnetId, address, { networkInterfaceId: id, allocationId }),
          `The Elastic IP address of ${address} on ${id} is no longer associated.`,
        );
      };
      const removeIpv4 = async () => {
        await unassignIpv4(networkInterfaceId, change.unassignIpv4);
        hasRemoved = true;
        // The undo steps run newest first: the addresses go back before their Elastic IP addresses
        for (const address of change.unassignIpv4) {
          const holder = holders.get(address);
          if (holder) undoElasticIp(address, holder);
        }
        onFailure(
          () => assignIpv4(networkInterfaceId, { addresses: change.unassignIpv4 }, false),
          `${change.unassignIpv4.join(', ')} is no longer on ${networkInterfaceId}.`,
        );
      };
      const addIpv4 = async (source: { addresses: string[] } | { count: number }) => {
        const assign = () => assignIpv4(networkInterfaceId, source, change.allowReassignment);
        const assigned = await assign().catch(async (error: unknown) => {
          const isFull = error instanceof Error && error.name === ADDRESS_LIMIT_ERROR;
          if (!isFull || hasRemoved) throw error;
          await removeIpv4();
          return assign();
        });
        const added = assigned.filter((address) => !holders.has(address));
        if (added.length > 0) {
          onFailure(
            () => unassignIpv4(networkInterfaceId, added),
            `${added.join(', ')} stayed on ${networkInterfaceId}.`,
          );
        }
        for (const address of assigned) {
          const holder = holders.get(address);
          if (!holder || holder.networkInterfaceId === networkInterfaceId) continue;
          const holderId = holder.networkInterfaceId;
          undoElasticIp(address, holder);
          onFailure(
            () => assignIpv4(holderId, { addresses: [address] }, true),
            `${address} moved from ${holderId} to ${networkInterfaceId} and stayed there.`,
          );
        }
      };
      const addIpv6 = async (source: { addresses: string[] } | { count: number }) => {
        const assigned = await assignIpv6(networkInterfaceId, source);
        onFailure(
          () => unassignIpv6(networkInterfaceId, assigned),
          `${assigned.join(', ')} stayed on ${networkInterfaceId}.`,
        );
      };
      const removeIpv6 = async () => {
        await unassignIpv6(networkInterfaceId, change.unassignIpv6);
        onFailure(
          () => assignIpv6(networkInterfaceId, { addresses: change.unassignIpv6 }),
          `${change.unassignIpv6.join(', ')} is no longer on ${networkInterfaceId}.`,
        );
      };
      const removesIpv6 = change.unassignIpv6.length > 0;
      const newIpv6Count = change.assignIpv6.length + change.assignIpv6Count;
      // Removed last, unless the new addresses only fit in the place of the old ones
      const removesIpv6First = removesIpv6 && ipv6Addresses.length + newIpv6Count > MAX_IPV6_ITEMS;
      if (change.assignIpv4.length > 0) await addIpv4({ addresses: change.assignIpv4 });
      if (change.assignIpv4Count > 0) await addIpv4({ count: change.assignIpv4Count });
      if (removesIpv6First) await removeIpv6();
      if (change.assignIpv6.length > 0) await addIpv6({ addresses: change.assignIpv6 });
      if (change.assignIpv6Count > 0) await addIpv6({ count: change.assignIpv6Count });
      if (!hasRemoved) await removeIpv4();
      if (removesIpv6 && !removesIpv6First) await removeIpv6();
    });
  }

  /**
   * IPv6 only: the emulator cannot change the IPv4 prefixes of an existing network interface. The
   * old prefixes go last, unless the new ones only fit in their place.
   */
  async function changeIpv6Prefixes(
    networkInterfaceId: string,
    { unassign, assign }: Ipv6PrefixChange,
  ): Promise<void> {
    const client = getClient();
    const isRemoving = unassign.length > 0;
    let heldCount = 0;
    if (isRemoving) {
      const { ipv6Prefixes } = await getNetworkInterface(networkInterfaceId);
      if (unassign.some((prefix) => !ipv6Prefixes.includes(prefix))) {
        throw changedSinceOpenedError(`The IPv6 prefixes of ${networkInterfaceId}`);
      }
      heldCount = ipv6Prefixes.length;
    }
    const add = (source: NonNullable<Ipv6PrefixChange['assign']>) =>
      client.send(
        new AssignIpv6AddressesCommand({
          NetworkInterfaceId: networkInterfaceId,
          ...('count' in source
            ? { Ipv6PrefixCount: source.count }
            : { Ipv6Prefixes: source.prefixes }),
        }),
      );
    const remove = (prefixes: string[]) =>
      client.send(
        new UnassignIpv6AddressesCommand({
          NetworkInterfaceId: networkInterfaceId,
          Ipv6Prefixes: prefixes,
        }),
      );
    const leftoverText = `Check the IPv6 prefixes of ${networkInterfaceId} before you save again.`;
    await withReportedRollback(leftoverText, async (onFailure) => {
      const removeOld = async () => {
        await remove(unassign);
        onFailure(
          () => add({ prefixes: unassign }),
          `${unassign.join(', ')} is no longer on ${networkInterfaceId}.`,
        );
      };
      const newCount = assign && 'count' in assign ? assign.count : (assign?.prefixes.length ?? 0);
      const removesFirst = isRemoving && heldCount + newCount > MAX_IPV6_ITEMS;
      if (removesFirst) await removeOld();
      if (assign) {
        const { AssignedIpv6Prefixes: assigned = [] } = await add(assign);
        onFailure(
          () => remove(assigned),
          `${assigned.join(', ')} stayed on ${networkInterfaceId}.`,
        );
      }
      if (isRemoving && !removesFirst) await removeOld();
    });
  }

  async function deleteNetworkInterface(networkInterfaceId: string): Promise<void> {
    await getClient().send(
      new DeleteNetworkInterfaceCommand({ NetworkInterfaceId: networkInterfaceId }),
    );
  }

  return {
    listNetworkInterfaces,
    getNetworkInterface,
    listInstanceOptions,
    createNetworkInterface,
    attachNetworkInterface,
    detachNetworkInterface,
    modifyNetworkInterface,
    changeIpAddresses,
    changeIpv6Prefixes,
    deleteNetworkInterface,
  };
}

export type NetworkInterfacesService = ReturnType<typeof createNetworkInterfacesService>;
