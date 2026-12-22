import {
  AssignIpv6AddressesCommand,
  AssignPrivateIpAddressesCommand,
  AttachNetworkInterfaceCommand,
  CreateNetworkInterfaceCommand,
  DeleteNetworkInterfaceCommand,
  DescribeInstancesCommand,
  DescribeNetworkInterfacesCommand,
  DetachNetworkInterfaceCommand,
  type EC2Client,
  type Instance,
  ModifyNetworkInterfaceAttributeCommand,
  type NetworkInterface,
  type NetworkInterfaceCreationType,
  UnassignIpv6AddressesCommand,
  UnassignPrivateIpAddressesCommand,
  paginateDescribeInstances,
  paginateDescribeNetworkInterfaces,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toIsoTime, toTags } from '../ec2-mappers.js';
import { ec2Error, toTagSpecifications } from '../security-groups/network-security-helpers.js';

/** EC2 answers 400 for missing resources and wrong states; the mapper keys on the names. */
const HTTP_BAD_REQUEST = 400;
/** The states in which an instance can take an interface or an Elastic IP address. */
const LIVE_INSTANCE_STATES = ['pending', 'running', 'stopping', 'stopped'];
const STANDARD_INTERFACE_TYPE = 'interface';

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
}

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
  /** The Elastic IP address allocation when the public address is one. */
  allocationId: string | null;
  ipv6Addresses: string[];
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
  groupIds: string[];
  tags: Ec2Tag[];
}

/** One attribute per request, as ModifyNetworkInterfaceAttribute takes them. */
export type NetworkInterfaceChange =
  | { description: string }
  | { sourceDestCheck: boolean }
  | { groupIds: string[] }
  | { deleteOnTermination: boolean };

/** The secondary private IPv4 addresses and the IPv6 addresses to take away and to add. */
export interface IpAddressChange {
  unassignIpv4: string[];
  unassignIpv6: string[];
  assignIpv4: string[];
  /** How many IPv4 addresses EC2 picks from the subnet, on top of the named ones. */
  assignIpv4Count: number;
  assignIpv6: string[];
  assignIpv6Count: number;
  /** Takes an address over from another network interface that holds it. */
  allowReassignment: boolean;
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
    allocationId: networkInterface.Association?.AllocationId ?? null,
    ipv6Addresses: (networkInterface.Ipv6Addresses ?? []).flatMap(
      (address) => address.Ipv6Address ?? [],
    ),
    ownerId: networkInterface.OwnerId ?? null,
    requesterManaged: networkInterface.RequesterManaged ?? false,
    sourceDestCheck: networkInterface.SourceDestCheck ?? true,
    tags: toTags(networkInterface.TagSet),
  };
}

function primaryInterfaceOf(instance: Instance) {
  return instance.NetworkInterfaces?.find(
    (networkInterface) => networkInterface.Attachment?.DeviceIndex === 0,
  );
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
        Groups: input.groupIds.length > 0 ? input.groupIds : undefined,
        TagSpecifications: toTagSpecifications('network-interface', input.tags),
      }),
    );
    return { networkInterfaceId: response.NetworkInterface?.NetworkInterfaceId ?? '' };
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

  async function detachNetworkInterface(networkInterfaceId: string, force: boolean): Promise<void> {
    const attachmentId = await attachmentIdOf(networkInterfaceId);
    await getClient().send(
      new DetachNetworkInterfaceCommand({ AttachmentId: attachmentId, Force: force }),
    );
  }

  async function modifyNetworkInterface(
    networkInterfaceId: string,
    change: NetworkInterfaceChange,
  ): Promise<void> {
    const target = { NetworkInterfaceId: networkInterfaceId };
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
      command = new ModifyNetworkInterfaceAttributeCommand({ ...target, Groups: change.groupIds });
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

  async function unassignIpv4(networkInterfaceId: string, addresses: string[]): Promise<void> {
    await getClient().send(
      new UnassignPrivateIpAddressesCommand({
        NetworkInterfaceId: networkInterfaceId,
        PrivateIpAddresses: addresses,
      }),
    );
  }

  async function unassignIpv6(networkInterfaceId: string, addresses: string[]): Promise<void> {
    await getClient().send(
      new UnassignIpv6AddressesCommand({
        NetworkInterfaceId: networkInterfaceId,
        Ipv6Addresses: addresses,
      }),
    );
  }

  /**
   * Applies the whole change, or none of it: EC2 takes each part in a call of its own, so a
   * refused part puts the earlier ones back. Removals go first to make room for the new ones.
   */
  async function changeIpAddresses(
    networkInterfaceId: string,
    change: IpAddressChange,
  ): Promise<void> {
    const undoSteps: Array<() => Promise<unknown>> = [];
    const addIpv4 = async (source: { addresses: string[] } | { count: number }) => {
      const assigned = await assignIpv4(networkInterfaceId, source, change.allowReassignment);
      undoSteps.push(() => unassignIpv4(networkInterfaceId, assigned));
    };
    const addIpv6 = async (source: { addresses: string[] } | { count: number }) => {
      const assigned = await assignIpv6(networkInterfaceId, source);
      undoSteps.push(() => unassignIpv6(networkInterfaceId, assigned));
    };
    try {
      if (change.unassignIpv4.length > 0) {
        await unassignIpv4(networkInterfaceId, change.unassignIpv4);
        undoSteps.push(() =>
          assignIpv4(networkInterfaceId, { addresses: change.unassignIpv4 }, false),
        );
      }
      if (change.unassignIpv6.length > 0) {
        await unassignIpv6(networkInterfaceId, change.unassignIpv6);
        undoSteps.push(() => assignIpv6(networkInterfaceId, { addresses: change.unassignIpv6 }));
      }
      if (change.assignIpv4.length > 0) await addIpv4({ addresses: change.assignIpv4 });
      if (change.assignIpv4Count > 0) await addIpv4({ count: change.assignIpv4Count });
      if (change.assignIpv6.length > 0) await addIpv6({ addresses: change.assignIpv6 });
      if (change.assignIpv6Count > 0) await addIpv6({ count: change.assignIpv6Count });
    } catch (error) {
      // The refusal is the error to report, so a failed undo step does not replace it
      for (const undo of undoSteps.reverse()) await undo().catch(() => undefined);
      throw error;
    }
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
    deleteNetworkInterface,
  };
}

export type NetworkInterfacesService = ReturnType<typeof createNetworkInterfacesService>;
