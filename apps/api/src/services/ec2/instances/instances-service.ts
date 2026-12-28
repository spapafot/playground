import { isUtf8 } from 'node:buffer';
import { isDeepStrictEqual } from 'node:util';
import {
  type Address,
  AssociateIamInstanceProfileCommand,
  DeleteVolumeCommand,
  DescribeAddressesCommand,
  DescribeIamInstanceProfileAssociationsCommand,
  DescribeImagesCommand,
  DescribeInstanceAttributeCommand,
  DescribeNetworkInterfacesCommand,
  DetachVolumeCommand,
  DisassociateIamInstanceProfileCommand,
  type EC2Client,
  type Filter,
  GetConsoleOutputCommand,
  GetConsoleScreenshotCommand,
  type GroupIdentifier,
  type Instance,
  type InstanceNetworkInterface,
  type InstanceStatus,
  type NetworkInterface,
  ModifyInstanceAttributeCommand,
  ModifyInstanceMetadataOptionsCommand,
  MonitorInstancesCommand,
  RebootInstancesCommand,
  ReplaceIamInstanceProfileAssociationCommand,
  type Reservation,
  type SecurityGroupRule,
  StartInstancesCommand,
  StopInstancesCommand,
  TerminateInstancesCommand,
  UnmonitorInstancesCommand,
  type Volume,
  paginateDescribeInstanceStatus,
  paginateDescribeInstances,
  paginateDescribeSecurityGroupRules,
  paginateDescribeVolumes,
} from '@aws-sdk/client-ec2';
import {
  type IAMClient,
  type InstanceProfile,
  paginateListInstanceProfiles,
} from '@aws-sdk/client-iam';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import type { Ec2Context } from '../ec2-context.js';
import { type Ec2Tag, nameFromTags, toIsoTime, toTags } from '../ec2-mappers.js';
import { applyListEdit } from '../../shared/loaded-state.js';
import { describeCpuCredits } from './instance-settings-service.js';
import { listLiveInstanceIds, withSharedVolumesKept } from './shared-volumes.js';
import { setPrimarySourceDestCheck } from './source-dest-check.js';

const HTTP_BAD_REQUEST = 400;
const TERMINATED_STATE = 'terminated';
const ENDING_STATES = new Set<string | undefined>(['shutting-down', TERMINATED_STATE]);
const AVAILABLE_VOLUME_STATE = 'available';
const IN_USE_VOLUME_STATE = 'in-use';
/** The tag Auto Scaling puts on the instances it launches. */
const AUTO_SCALING_GROUP_TAG = 'aws:autoscaling:groupName';
/** IAM instance profile associations that still hold the instance. */
const ACTIVE_ASSOCIATION_STATES = new Set(['associating', 'associated']);
/** The emulator completes a transition in about 550 ms; 10 s leaves a wide margin. */
const DEFAULT_WAIT_TIMEOUT_MS = 10_000;
const DEFAULT_POLL_INTERVAL_MS = 250;

/**
 * An error shaped like an SDK service error, so toApiError maps it by name: a name ending in
 * NotFound becomes a 404.
 */
export class InstanceRequestError extends Error {
  readonly $metadata = { httpStatusCode: HTTP_BAD_REQUEST };

  constructor(name: string, message: string) {
    super(message);
    this.name = name;
  }
}

export interface InstanceSecurityGroup {
  groupId: string;
  groupName: string;
}

/** DescribeInstanceStatus values: ok, impaired, initializing, insufficient-data, not-applicable. */
export interface InstanceStatusChecks {
  systemStatus: string | null;
  instanceStatus: string | null;
}

/** What the Instances list shows and filters by. */
export interface InstanceSummary {
  instanceId: string;
  name: string | null;
  state: string | null;
  instanceType: string | null;
  /** Null when DescribeInstanceStatus has no entry for the instance. */
  statusChecks: InstanceStatusChecks | null;
  availabilityZone: string | null;
  publicDnsName: string | null;
  publicIpAddress: string | null;
  privateIpAddress: string | null;
  privateDnsName: string | null;
  /** The associated Elastic IP, from DescribeAddresses. */
  elasticIp: string | null;
  ipv6Addresses: string[];
  /** disabled, disabling, enabled, pending */
  monitoring: string | null;
  securityGroups: InstanceSecurityGroup[];
  keyName: string | null;
  launchTime: string | null;
  platformDetails: string | null;
  managed: boolean;
  /** The service principal that manages the instance, if any. */
  operator: string | null;
  vpcId: string | null;
  subnetId: string | null;
  imageId: string | null;
  /** Launched with HibernationOptions.Configured, so it can be hibernated. */
  hibernationConfigured: boolean;
  placementGroupName: string | null;
  iamInstanceProfileArn: string | null;
  tags: Ec2Tag[];
}

export interface InstanceNetworkInterfaceSummary {
  networkInterfaceId: string;
  deviceIndex: number | null;
  networkCardIndex: number | null;
  description: string | null;
  publicIpAddress: string | null;
  privateIpAddress: string | null;
  privateDnsName: string | null;
  ipv6Addresses: string[];
  secondaryPrivateIpAddresses: string[];
  attachTime: string | null;
  ownerId: string | null;
  attachmentStatus: string | null;
  vpcId: string | null;
  subnetId: string | null;
  deleteOnTermination: boolean | null;
  sourceDestCheck: boolean | null;
  securityGroups: InstanceSecurityGroup[];
  interfaceType: string | null;
  ipv4Prefixes: string[];
  ipv6Prefixes: string[];
  enaExpress: boolean;
  enaExpressUdp: boolean;
  /** Null when the instance type decides. */
  enaQueueCount: number | null;
}

export interface InstanceElasticIp {
  allocationId: string | null;
  publicIp: string | null;
  name: string | null;
  domain: string | null;
  publicIpv4Pool: string | null;
  associationId: string | null;
  networkInterfaceId: string | null;
  privateIpAddress: string | null;
}

export interface InstanceMetadataOptions {
  /** pending while a change is applied, then applied. */
  state: string | null;
  httpEndpoint: string | null;
  httpTokens: string | null;
  httpPutResponseHopLimit: number | null;
  httpProtocolIpv6: string | null;
  instanceMetadataTags: string | null;
}

export interface InstanceCpuCounts {
  coreCount: number;
  threadsPerCore: number;
}

export interface InstanceDetail extends InstanceSummary {
  instanceArn: string | null;
  ownerId: string | null;
  reservationId: string | null;
  amiLaunchIndex: number | null;
  imageName: string | null;
  imageLocation: string | null;
  stateTransitionReason: string | null;
  stateReasonMessage: string | null;
  architecture: string | null;
  rootDeviceName: string | null;
  rootDeviceType: string | null;
  ebsOptimized: boolean | null;
  virtualizationType: string | null;
  tenancy: string | null;
  availabilityZoneId: string | null;
  placementGroupId: string | null;
  partitionNumber: number | null;
  hostId: string | null;
  affinity: string | null;
  hostResourceGroupName: string | null;
  /** CoreCount x ThreadsPerCore. */
  vcpus: number | null;
  cpuOptions: InstanceCpuCounts | null;
  bootMode: string | null;
  currentInstanceBootMode: string | null;
  usageOperation: string | null;
  kernelId: string | null;
  ramdiskId: string | null;
  /** "normal" for On-Demand instances; spot or capacity-block otherwise. */
  lifecycle: string;
  enclaveEnabled: boolean | null;
  capacityReservationId: string | null;
  capacityReservationPreference: string | null;
  metadataOptions: InstanceMetadataOptions | null;
  hostnameType: string | null;
  resourceNameDnsARecord: boolean | null;
  resourceNameDnsAaaaRecord: boolean | null;
  /** The role of the instance profile; the profile name when IAM does not know the profile. */
  iamRoleName: string | null;
  autoScalingGroupName: string | null;
  sourceDestCheck: boolean | null;
  networkInterfaces: InstanceNetworkInterfaceSummary[];
  elasticIps: InstanceElasticIp[];
  terminationProtection: boolean;
  stopProtection: boolean;
  /** stop or terminate */
  shutdownBehavior: string | null;
  /** standard or unlimited; null for a type without CPU credits. */
  cpuCredits: string | null;
  /** default or disabled */
  autoRecovery: string | null;
  /** default or disabled */
  rebootMigration: string | null;
  /** default, vpc-1 or ebs-1 */
  bandwidthWeighting: string | null;
  /** The reservation the instance must run in, when its setting names one. */
  capacityReservationTargetId: string | null;
  spotInstanceRequestId: string | null;
}

export interface InstanceSecurityGroupRule {
  securityGroupRuleId: string;
  groupId: string | null;
  name: string | null;
  isEgress: boolean;
  /** "-1" for all protocols, as the API gives it. */
  ipProtocol: string | null;
  fromPort: number | null;
  toPort: number | null;
  cidrIpv4: string | null;
  cidrIpv6: string | null;
  prefixListId: string | null;
  referencedGroupId: string | null;
  description: string | null;
}

/** A block device mapping of the instance, with its volume's details where the volume exists. */
export interface InstanceBlockDevice {
  deviceName: string | null;
  volumeId: string | null;
  attachmentStatus: string | null;
  attachTime: string | null;
  deleteOnTermination: boolean | null;
  sizeGiB: number | null;
  volumeState: string | null;
  volumeType: string | null;
  encrypted: boolean | null;
  kmsKeyId: string | null;
}

export interface InstanceProfileOption {
  instanceProfileName: string;
  instanceProfileId: string | null;
  arn: string;
  roleNames: string[];
}

export interface ConsoleOutput {
  /** The decoded text; empty when the instance has written nothing yet. */
  output: string;
  timestamp: string | null;
}

/** EC2 keeps the options that are left out. */
export interface MetadataOptionsInput {
  httpEndpoint?: 'enabled' | 'disabled';
  httpTokens?: 'optional' | 'required';
  httpPutResponseHopLimit?: number;
  httpProtocolIpv6?: 'enabled' | 'disabled';
  instanceMetadataTags?: 'enabled' | 'disabled';
}

export interface InstanceUserData {
  /** Empty when the user data is binary. */
  userData: string;
  /** For example a gzip archive: its bytes would not survive an edit as text. */
  isBinary: boolean;
}

export interface InstancesServiceOptions {
  /** How long terminate waits for the instances and volumes to settle. */
  waitTimeoutMs?: number;
  pollIntervalMs?: number;
}

function emptyToNull(value: string | null | undefined): string | null {
  return value ? value : null;
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function waitUntil(
  check: () => Promise<boolean>,
  timeoutMs: number,
  intervalMs: number,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await check()) return true;
    if (Date.now() >= deadline) return false;
    await sleep(intervalMs);
  }
}

function idFilter(name: string, values: readonly string[]): Filter[] {
  return [{ Name: name, Values: [...values] }];
}

export function toInstanceSecurityGroup(group: GroupIdentifier): InstanceSecurityGroup {
  return { groupId: group.GroupId ?? '', groupName: group.GroupName ?? '' };
}

export function toStatusChecks(status: InstanceStatus | undefined): InstanceStatusChecks | null {
  if (!status) return null;
  return {
    systemStatus: status.SystemStatus?.Status ?? null,
    instanceStatus: status.InstanceStatus?.Status ?? null,
  };
}

function ipv6AddressesOf(interfaces: readonly InstanceNetworkInterface[]): string[] {
  return interfaces.flatMap((networkInterface) =>
    (networkInterface.Ipv6Addresses ?? []).flatMap((address) =>
      address.Ipv6Address ? [address.Ipv6Address] : [],
    ),
  );
}

export function toInstanceSummary(
  instance: Instance,
  extras: { status?: InstanceStatus; elasticIp?: string | null } = {},
): InstanceSummary {
  return {
    instanceId: instance.InstanceId ?? '',
    name: nameFromTags(instance.Tags),
    state: instance.State?.Name ?? null,
    instanceType: instance.InstanceType ?? null,
    statusChecks: toStatusChecks(extras.status),
    availabilityZone: instance.Placement?.AvailabilityZone ?? null,
    publicDnsName: emptyToNull(instance.PublicDnsName),
    publicIpAddress: emptyToNull(instance.PublicIpAddress),
    privateIpAddress: emptyToNull(instance.PrivateIpAddress),
    privateDnsName: emptyToNull(instance.PrivateDnsName),
    elasticIp: extras.elasticIp ?? null,
    ipv6Addresses: ipv6AddressesOf(instance.NetworkInterfaces ?? []),
    monitoring: instance.Monitoring?.State ?? null,
    securityGroups: (instance.SecurityGroups ?? []).map(toInstanceSecurityGroup),
    keyName: emptyToNull(instance.KeyName),
    launchTime: toIsoTime(instance.LaunchTime),
    platformDetails: emptyToNull(instance.PlatformDetails),
    managed: instance.Operator?.Managed ?? false,
    operator: emptyToNull(instance.Operator?.Principal),
    vpcId: emptyToNull(instance.VpcId),
    subnetId: emptyToNull(instance.SubnetId),
    imageId: emptyToNull(instance.ImageId),
    hibernationConfigured: instance.HibernationOptions?.Configured ?? false,
    placementGroupName: emptyToNull(instance.Placement?.GroupName),
    iamInstanceProfileArn: emptyToNull(instance.IamInstanceProfile?.Arn),
    tags: toTags(instance.Tags),
  };
}

/** DescribeInstances leaves out the prefixes and ENA settings that `settings` has. */
export function toInstanceNetworkInterface(
  networkInterface: InstanceNetworkInterface,
  settings: NetworkInterface | undefined,
): InstanceNetworkInterfaceSummary {
  const enaSrd = settings?.Attachment?.EnaSrdSpecification;
  return {
    networkInterfaceId: networkInterface.NetworkInterfaceId ?? '',
    deviceIndex: networkInterface.Attachment?.DeviceIndex ?? null,
    networkCardIndex: networkInterface.Attachment?.NetworkCardIndex ?? null,
    description: emptyToNull(networkInterface.Description),
    publicIpAddress: emptyToNull(networkInterface.Association?.PublicIp),
    privateIpAddress: emptyToNull(networkInterface.PrivateIpAddress),
    privateDnsName: emptyToNull(networkInterface.PrivateDnsName),
    ipv6Addresses: ipv6AddressesOf([networkInterface]),
    secondaryPrivateIpAddresses: (networkInterface.PrivateIpAddresses ?? []).flatMap((address) =>
      !address.Primary && address.PrivateIpAddress ? [address.PrivateIpAddress] : [],
    ),
    attachTime: toIsoTime(networkInterface.Attachment?.AttachTime),
    ownerId: emptyToNull(networkInterface.OwnerId),
    attachmentStatus: networkInterface.Attachment?.Status ?? null,
    vpcId: emptyToNull(networkInterface.VpcId),
    subnetId: emptyToNull(networkInterface.SubnetId),
    deleteOnTermination: networkInterface.Attachment?.DeleteOnTermination ?? null,
    sourceDestCheck: networkInterface.SourceDestCheck ?? null,
    securityGroups: (networkInterface.Groups ?? []).map(toInstanceSecurityGroup),
    interfaceType: emptyToNull(networkInterface.InterfaceType),
    ipv4Prefixes: (settings?.Ipv4Prefixes ?? []).flatMap((prefix) => prefix.Ipv4Prefix ?? []),
    ipv6Prefixes: (settings?.Ipv6Prefixes ?? []).flatMap((prefix) => prefix.Ipv6Prefix ?? []),
    enaExpress: enaSrd?.EnaSrdEnabled ?? false,
    enaExpressUdp: enaSrd?.EnaSrdUdpSpecification?.EnaSrdUdpEnabled ?? false,
    enaQueueCount: settings?.Attachment?.EnaQueueCount ?? null,
  };
}

export function toInstanceElasticIp(address: Address): InstanceElasticIp {
  return {
    allocationId: emptyToNull(address.AllocationId),
    publicIp: emptyToNull(address.PublicIp),
    name: nameFromTags(address.Tags),
    domain: address.Domain ?? null,
    publicIpv4Pool: emptyToNull(address.PublicIpv4Pool),
    associationId: emptyToNull(address.AssociationId),
    networkInterfaceId: emptyToNull(address.NetworkInterfaceId),
    privateIpAddress: emptyToNull(address.PrivateIpAddress),
  };
}

/** The ARN the console shows; DescribeInstances has none, so it is built from the owner. */
export function instanceArn(
  instanceId: string,
  ownerId: string | undefined,
  availabilityZone: string | undefined,
): string | null {
  if (!ownerId || !availabilityZone) return null;
  // us-east-1a is in us-east-1: the zone is the Region plus one letter
  const region = availabilityZone.slice(0, -1);
  return `arn:aws:ec2:${region}:${ownerId}:instance/${instanceId}`;
}

function cpuCountsOf({ CpuOptions }: Instance): InstanceCpuCounts | null {
  if (CpuOptions?.CoreCount === undefined || CpuOptions.ThreadsPerCore === undefined) return null;
  return { coreCount: CpuOptions.CoreCount, threadsPerCore: CpuOptions.ThreadsPerCore };
}

export interface InstanceDetailExtras {
  status?: InstanceStatus;
  addresses: readonly Address[];
  /** The attached interfaces as DescribeNetworkInterfaces answers them. */
  interfaces: readonly NetworkInterface[];
  terminationProtection: boolean;
  stopProtection: boolean;
  shutdownBehavior: string | null;
  cpuCredits: string | null;
  imageName: string | null;
  imageLocation: string | null;
  iamRoleName: string | null;
}

export function toInstanceDetail(
  instance: Instance,
  reservation: Pick<Reservation, 'ReservationId' | 'OwnerId'>,
  extras: InstanceDetailExtras,
): InstanceDetail {
  const elasticIps = extras.addresses.map(toInstanceElasticIp);
  const cpuCounts = cpuCountsOf(instance);
  const instanceId = instance.InstanceId ?? '';
  return {
    ...toInstanceSummary(instance, {
      status: extras.status,
      elasticIp: elasticIps[0]?.publicIp ?? null,
    }),
    instanceArn: instanceArn(instanceId, reservation.OwnerId, instance.Placement?.AvailabilityZone),
    ownerId: emptyToNull(reservation.OwnerId),
    reservationId: emptyToNull(reservation.ReservationId),
    amiLaunchIndex: instance.AmiLaunchIndex ?? null,
    imageName: extras.imageName,
    imageLocation: extras.imageLocation,
    stateTransitionReason: emptyToNull(instance.StateTransitionReason),
    stateReasonMessage: emptyToNull(instance.StateReason?.Message),
    architecture: instance.Architecture ?? null,
    rootDeviceName: emptyToNull(instance.RootDeviceName),
    rootDeviceType: instance.RootDeviceType ?? null,
    ebsOptimized: instance.EbsOptimized ?? null,
    virtualizationType: instance.VirtualizationType ?? null,
    tenancy: instance.Placement?.Tenancy ?? null,
    availabilityZoneId: emptyToNull(instance.Placement?.AvailabilityZoneId),
    placementGroupId: emptyToNull(instance.Placement?.GroupId),
    partitionNumber: instance.Placement?.PartitionNumber ?? null,
    hostId: emptyToNull(instance.Placement?.HostId),
    affinity: emptyToNull(instance.Placement?.Affinity),
    hostResourceGroupName: emptyToNull(instance.Placement?.HostResourceGroupArn),
    vcpus: cpuCounts && cpuCounts.coreCount * cpuCounts.threadsPerCore,
    cpuOptions: cpuCounts,
    bootMode: instance.BootMode ?? null,
    currentInstanceBootMode: instance.CurrentInstanceBootMode ?? null,
    usageOperation: emptyToNull(instance.UsageOperation),
    kernelId: emptyToNull(instance.KernelId),
    ramdiskId: emptyToNull(instance.RamdiskId),
    lifecycle: instance.InstanceLifecycle ?? 'normal',
    enclaveEnabled: instance.EnclaveOptions?.Enabled ?? null,
    capacityReservationId: emptyToNull(instance.CapacityReservationId),
    capacityReservationPreference:
      instance.CapacityReservationSpecification?.CapacityReservationPreference ?? null,
    metadataOptions: instance.MetadataOptions
      ? {
          state: instance.MetadataOptions.State ?? null,
          httpEndpoint: instance.MetadataOptions.HttpEndpoint ?? null,
          httpTokens: instance.MetadataOptions.HttpTokens ?? null,
          httpPutResponseHopLimit: instance.MetadataOptions.HttpPutResponseHopLimit ?? null,
          httpProtocolIpv6: instance.MetadataOptions.HttpProtocolIpv6 ?? null,
          instanceMetadataTags: instance.MetadataOptions.InstanceMetadataTags ?? null,
        }
      : null,
    hostnameType: instance.PrivateDnsNameOptions?.HostnameType ?? null,
    resourceNameDnsARecord: instance.PrivateDnsNameOptions?.EnableResourceNameDnsARecord ?? null,
    resourceNameDnsAaaaRecord:
      instance.PrivateDnsNameOptions?.EnableResourceNameDnsAAAARecord ?? null,
    iamRoleName: extras.iamRoleName,
    autoScalingGroupName:
      instance.Tags?.find((tag) => tag.Key === AUTO_SCALING_GROUP_TAG)?.Value ?? null,
    sourceDestCheck: instance.SourceDestCheck ?? null,
    networkInterfaces: (instance.NetworkInterfaces ?? []).map((networkInterface) =>
      toInstanceNetworkInterface(
        networkInterface,
        extras.interfaces.find(
          (item) => item.NetworkInterfaceId === networkInterface.NetworkInterfaceId,
        ),
      ),
    ),
    elasticIps,
    terminationProtection: extras.terminationProtection,
    stopProtection: extras.stopProtection,
    shutdownBehavior: extras.shutdownBehavior,
    cpuCredits: extras.cpuCredits,
    autoRecovery: instance.MaintenanceOptions?.AutoRecovery ?? null,
    rebootMigration: instance.MaintenanceOptions?.RebootMigration ?? null,
    bandwidthWeighting: instance.NetworkPerformanceOptions?.BandwidthWeighting ?? null,
    capacityReservationTargetId:
      instance.CapacityReservationSpecification?.CapacityReservationTarget?.CapacityReservationId ??
      null,
    spotInstanceRequestId: emptyToNull(instance.SpotInstanceRequestId),
  };
}

export function toInstanceSecurityGroupRule(rule: SecurityGroupRule): InstanceSecurityGroupRule {
  return {
    securityGroupRuleId: rule.SecurityGroupRuleId ?? '',
    groupId: emptyToNull(rule.GroupId),
    name: nameFromTags(rule.Tags),
    isEgress: rule.IsEgress ?? false,
    ipProtocol: emptyToNull(rule.IpProtocol),
    fromPort: rule.FromPort ?? null,
    toPort: rule.ToPort ?? null,
    cidrIpv4: emptyToNull(rule.CidrIpv4),
    cidrIpv6: emptyToNull(rule.CidrIpv6),
    prefixListId: emptyToNull(rule.PrefixListId),
    referencedGroupId: emptyToNull(rule.ReferencedGroupInfo?.GroupId),
    description: emptyToNull(rule.Description),
  };
}

export function toInstanceBlockDevices(
  instance: Instance,
  volumes: readonly Volume[],
): InstanceBlockDevice[] {
  const volumesById = new Map(volumes.map((volume) => [volume.VolumeId ?? '', volume]));
  return (instance.BlockDeviceMappings ?? []).map((mapping) => {
    const volume = volumesById.get(mapping.Ebs?.VolumeId ?? '');
    return {
      deviceName: emptyToNull(mapping.DeviceName),
      volumeId: emptyToNull(mapping.Ebs?.VolumeId),
      attachmentStatus: mapping.Ebs?.Status ?? null,
      attachTime: toIsoTime(mapping.Ebs?.AttachTime),
      deleteOnTermination: mapping.Ebs?.DeleteOnTermination ?? null,
      sizeGiB: volume?.Size ?? null,
      volumeState: volume?.State ?? null,
      volumeType: volume?.VolumeType ?? null,
      encrypted: volume?.Encrypted ?? null,
      kmsKeyId: emptyToNull(volume?.KmsKeyId),
    };
  });
}

export function toInstanceProfileOption(profile: InstanceProfile): InstanceProfileOption {
  return {
    instanceProfileName: profile.InstanceProfileName ?? '',
    instanceProfileId: emptyToNull(profile.InstanceProfileId),
    arn: profile.Arn ?? '',
    roleNames: (profile.Roles ?? []).map((role) => role.RoleName ?? ''),
  };
}

function decodeBase64(value: string | undefined): string {
  return value ? Buffer.from(value, 'base64').toString('utf8') : '';
}

/** Volume IDs by instance ID. */
type OwnedVolumes = ReadonlyMap<string, string[]>;

export function createInstancesService(
  clients: Pick<Ec2Context, 'ec2' | 'iam'>,
  options: InstancesServiceOptions = {},
) {
  const getClient: () => EC2Client = clients.ec2;
  const getIamClient: () => IAMClient = clients.iam;
  const waitTimeoutMs = options.waitTimeoutMs ?? DEFAULT_WAIT_TIMEOUT_MS;
  const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;

  async function describeReservations(filters?: Filter[]): Promise<Reservation[]> {
    const reservations: Reservation[] = [];
    for await (const page of paginateDescribeInstances(
      { client: getClient() },
      { Filters: filters },
    )) {
      reservations.push(...(page.Reservations ?? []));
    }
    return reservations;
  }

  // A filter instead of InstanceIds: the emulator calls an unknown ID malformed, while a
  // filter simply matches nothing
  async function describeInstancesById(instanceIds: readonly string[]): Promise<Instance[]> {
    const reservations = await describeReservations(idFilter('instance-id', instanceIds));
    return reservations.flatMap((reservation) => reservation.Instances ?? []);
  }

  async function findInstance(
    instanceId: string,
  ): Promise<{ instance: Instance; reservation: Reservation }> {
    const reservations = await describeReservations(idFilter('instance-id', [instanceId]));
    for (const reservation of reservations) {
      const instance = reservation.Instances?.find((item) => item.InstanceId === instanceId);
      if (instance) return { instance, reservation };
    }
    throw new InstanceRequestError(
      'InvalidInstanceID.NotFound',
      `The instance ID '${instanceId}' does not exist`,
    );
  }

  async function describeStatuses(instanceIds?: readonly string[]): Promise<InstanceStatus[]> {
    const statuses: InstanceStatus[] = [];
    const pages = paginateDescribeInstanceStatus(
      { client: getClient() },
      { IncludeAllInstances: true, InstanceIds: instanceIds ? [...instanceIds] : undefined },
    );
    for await (const page of pages) {
      statuses.push(...(page.InstanceStatuses ?? []));
    }
    return statuses;
  }

  async function describeAddresses(filters?: Filter[]): Promise<Address[]> {
    const response = await getClient().send(new DescribeAddressesCommand({ Filters: filters }));
    return response.Addresses ?? [];
  }

  async function describeVolumes(volumeIds: readonly string[]): Promise<Volume[]> {
    if (volumeIds.length === 0) return [];
    const volumes: Volume[] = [];
    const pages = paginateDescribeVolumes(
      { client: getClient() },
      { Filters: idFilter('volume-id', volumeIds) },
    );
    for await (const page of pages) {
      volumes.push(...(page.Volumes ?? []));
    }
    return volumes;
  }

  async function listInstanceProfiles(): Promise<InstanceProfileOption[]> {
    const profiles: InstanceProfileOption[] = [];
    for await (const page of paginateListInstanceProfiles({ client: getIamClient() }, {})) {
      profiles.push(...(page.InstanceProfiles ?? []).map(toInstanceProfileOption));
    }
    return profiles;
  }

  async function findRoleName(profileArn: string | undefined): Promise<string | null> {
    if (!profileArn) return null;
    const profile = (await listInstanceProfiles()).find((item) => item.arn === profileArn);
    // The emulator accepts any profile name on association, so IAM may not know the profile
    return profile?.roleNames[0] ?? profileArn.split('/').at(-1) ?? null;
  }

  async function findImage(imageId: string | undefined) {
    if (!imageId) return undefined;
    // A filter, so a deregistered image gives no match instead of an error
    const response = await getClient().send(
      new DescribeImagesCommand({ Filters: idFilter('image-id', [imageId]) }),
    );
    return response.Images?.[0];
  }

  async function describeAttribute(
    instanceId: string,
    attribute:
      'disableApiStop' | 'disableApiTermination' | 'instanceInitiatedShutdownBehavior' | 'userData',
  ) {
    return getClient().send(
      new DescribeInstanceAttributeCommand({ InstanceId: instanceId, Attribute: attribute }),
    );
  }

  async function listInstances(): Promise<InstanceSummary[]> {
    const [reservations, statuses, addresses] = await Promise.all([
      describeReservations(),
      describeStatuses(),
      describeAddresses(),
    ]);
    const statusById = new Map(statuses.map((status) => [status.InstanceId ?? '', status]));
    const elasticIpById = new Map(
      addresses.flatMap((address) =>
        address.InstanceId && address.PublicIp ? [[address.InstanceId, address.PublicIp]] : [],
      ),
    );
    return reservations
      .flatMap((reservation) => reservation.Instances ?? [])
      .map((instance) =>
        toInstanceSummary(instance, {
          status: statusById.get(instance.InstanceId ?? ''),
          elasticIp: elasticIpById.get(instance.InstanceId ?? ''),
        }),
      );
  }

  async function describeInterfaces(instanceId: string): Promise<NetworkInterface[]> {
    const { NetworkInterfaces = [] } = await getClient().send(
      new DescribeNetworkInterfacesCommand({
        Filters: idFilter('attachment.instance-id', [instanceId]),
      }),
    );
    return NetworkInterfaces;
  }

  async function getInstance(instanceId: string): Promise<InstanceDetail> {
    const { instance, reservation } = await findInstance(instanceId);
    const [
      statuses,
      addresses,
      interfaces,
      termination,
      stop,
      shutdown,
      cpuCredits,
      image,
      iamRoleName,
    ] = await Promise.all([
      describeStatuses([instanceId]),
      describeAddresses(idFilter('instance-id', [instanceId])),
      describeInterfaces(instanceId),
      describeAttribute(instanceId, 'disableApiTermination'),
      describeAttribute(instanceId, 'disableApiStop'),
      describeAttribute(instanceId, 'instanceInitiatedShutdownBehavior'),
      describeCpuCredits(getClient(), instanceId, instance.InstanceType),
      findImage(instance.ImageId),
      findRoleName(instance.IamInstanceProfile?.Arn),
    ]);
    return toInstanceDetail(instance, reservation, {
      status: statuses.find((status) => status.InstanceId === instanceId),
      addresses,
      interfaces,
      terminationProtection: termination.DisableApiTermination?.Value ?? false,
      stopProtection: stop.DisableApiStop?.Value ?? false,
      shutdownBehavior: shutdown.InstanceInitiatedShutdownBehavior?.Value ?? null,
      cpuCredits,
      imageName: emptyToNull(image?.Name),
      imageLocation: emptyToNull(image?.ImageLocation),
      iamRoleName,
    });
  }

  async function startInstances(instanceIds: string[]): Promise<void> {
    await getClient().send(new StartInstancesCommand({ InstanceIds: instanceIds }));
  }

  async function stopInstances(instanceIds: string[], hibernate = false): Promise<void> {
    await getClient().send(
      new StopInstancesCommand({ InstanceIds: instanceIds, Hibernate: hibernate || undefined }),
    );
  }

  async function rebootInstances(instanceIds: string[]): Promise<void> {
    await getClient().send(new RebootInstancesCommand({ InstanceIds: instanceIds }));
  }

  /** True while an instance that is not ending uses the volume (Multi-Attach). */
  async function isUsedElsewhere(volume: Volume): Promise<boolean> {
    const instanceIds = (volume.Attachments ?? []).flatMap(({ InstanceId }) => InstanceId ?? []);
    return (await listLiveInstanceIds(getClient(), instanceIds)).size > 0;
  }

  /** Detaches and deletes the volumes the emulator left behind on terminated instances. */
  async function deleteLeftoverVolumes(volumeIds: readonly string[]): Promise<void> {
    const attached: Volume[] = [];
    for (const volume of await describeVolumes(volumeIds)) {
      if (volume.State !== IN_USE_VOLUME_STATE || (await isUsedElsewhere(volume))) continue;
      attached.push(volume);
    }
    for (const volume of attached) {
      await getClient().send(new DetachVolumeCommand({ VolumeId: volume.VolumeId }));
    }
    const attachedIds = attached.map((volume) => volume.VolumeId ?? '');
    await waitUntil(
      async () =>
        (await describeVolumes(attachedIds)).every(
          (volume) => volume.State === AVAILABLE_VOLUME_STATE,
        ),
      waitTimeoutMs,
      pollIntervalMs,
    );
    for (const volume of await describeVolumes(volumeIds)) {
      if (volume.State === AVAILABLE_VOLUME_STATE) {
        await getClient().send(new DeleteVolumeCommand({ VolumeId: volume.VolumeId }));
      }
    }
  }

  /**
   * The instances that are not ending yet, with the volumes that belong to their life
   * (DeleteOnTermination). A terminated instance no longer names its volumes.
   */
  async function listOwnedVolumes(instanceIds: readonly string[]): Promise<OwnedVolumes> {
    if (instanceIds.length === 0) return new Map();
    const instances = await describeInstancesById(instanceIds);
    return new Map(
      instances
        .filter((instance) => !ENDING_STATES.has(instance.State?.Name))
        .map((instance) => [
          instance.InstanceId ?? '',
          (instance.BlockDeviceMappings ?? []).flatMap((mapping) =>
            mapping.Ebs?.DeleteOnTermination && mapping.Ebs.VolumeId ? [mapping.Ebs.VolumeId] : [],
          ),
        ]),
    );
  }

  /**
   * Older releases of the emulator leave the DeleteOnTermination volumes in-use on a terminated
   * instance. Deletes the ones of the instances that are ending now, and waits for that. It ends
   * no instance itself, and leaves the others alone with their volumes.
   */
  async function deleteVolumesOfEnded(volumes: OwnedVolumes): Promise<void> {
    if (volumes.size === 0) return;
    const endingIds = (await describeInstancesById([...volumes.keys()]))
      .filter((instance) => ENDING_STATES.has(instance.State?.Name))
      .map((instance) => instance.InstanceId ?? '');
    const volumeIds = endingIds.flatMap((instanceId) => volumes.get(instanceId) ?? []);
    if (volumeIds.length === 0) return;
    const terminated = await waitUntil(
      async () =>
        (await describeInstancesById(endingIds)).every(
          (instance) => instance.State?.Name === TERMINATED_STATE,
        ),
      waitTimeoutMs,
      pollIntervalMs,
    );
    if (terminated) await deleteLeftoverVolumes(volumeIds);
  }

  async function terminateInstances(instanceIds: string[]): Promise<void> {
    const volumes = await withSharedVolumesKept(getClient(), instanceIds, async () => {
      const owned = await listOwnedVolumes(instanceIds);
      await getClient().send(new TerminateInstancesCommand({ InstanceIds: instanceIds }));
      return owned;
    });
    await deleteVolumesOfEnded(volumes);
  }

  async function getUserData(instanceId: string): Promise<InstanceUserData> {
    const response = await describeAttribute(instanceId, 'userData');
    const encoded = response.UserData?.Value ?? '';
    const isBinary = !isUtf8(Buffer.from(encoded, 'base64'));
    return { userData: isBinary ? '' : decodeBase64(encoded), isBinary };
  }

  /** Refused when the user data is no longer the `loaded` one that the text was edited from. */
  async function setUserData(
    instanceId: string,
    userData: string,
    loaded: InstanceUserData,
  ): Promise<void> {
    if (!isDeepStrictEqual(await getUserData(instanceId), loaded)) {
      throw changedSinceOpenedError(`The user data of ${instanceId}`);
    }
    // The SDK base64-encodes blob attributes itself, so it gets the raw bytes
    await getClient().send(
      new ModifyInstanceAttributeCommand({
        InstanceId: instanceId,
        UserData: { Value: new TextEncoder().encode(userData) },
      }),
    );
  }

  async function setInstanceType(instanceId: string, instanceType: string): Promise<void> {
    await getClient().send(
      new ModifyInstanceAttributeCommand({
        InstanceId: instanceId,
        InstanceType: { Value: instanceType },
      }),
    );
  }

  async function setTerminationProtection(instanceId: string, enabled: boolean): Promise<void> {
    await getClient().send(
      new ModifyInstanceAttributeCommand({
        InstanceId: instanceId,
        DisableApiTermination: { Value: enabled },
      }),
    );
  }

  async function setShutdownBehavior(instanceId: string, behavior: string): Promise<void> {
    await getClient().send(
      new ModifyInstanceAttributeCommand({
        InstanceId: instanceId,
        InstanceInitiatedShutdownBehavior: { Value: behavior },
      }),
    );
  }

  async function setSourceDestCheck(instanceId: string, enabled: boolean): Promise<void> {
    const { instance } = await findInstance(instanceId);
    const primary = instance.NetworkInterfaces?.find(
      ({ Attachment }) => Attachment?.DeviceIndex === 0,
    );
    if (!primary?.NetworkInterfaceId) {
      throw new InstanceRequestError(
        'IncorrectInstanceState',
        `The instance ${instanceId} has no primary network interface.`,
      );
    }
    await setPrimarySourceDestCheck(
      getClient(),
      {
        instanceId,
        networkInterfaceId: primary.NetworkInterfaceId,
        isEnabled: primary.SourceDestCheck ?? true,
      },
      enabled,
    );
  }

  /** `loaded` are the groups that the page showed: groups added elsewhere since then stay. */
  async function setSecurityGroups(
    instanceId: string,
    desired: string[],
    loaded: string[],
  ): Promise<void> {
    const { instance } = await findInstance(instanceId);
    const current = (instance.SecurityGroups ?? []).flatMap((group) => group.GroupId ?? []);
    const groupIds = applyListEdit(current, loaded, desired);
    if (groupIds.length === 0)
      throw changedSinceOpenedError(`The security groups of ${instanceId}`);
    await getClient().send(
      new ModifyInstanceAttributeCommand({ InstanceId: instanceId, Groups: groupIds }),
    );
  }

  async function setMetadataOptions(
    instanceId: string,
    metadata: MetadataOptionsInput,
  ): Promise<void> {
    await getClient().send(
      new ModifyInstanceMetadataOptionsCommand({
        InstanceId: instanceId,
        HttpEndpoint: metadata.httpEndpoint,
        HttpTokens: metadata.httpTokens,
        HttpPutResponseHopLimit: metadata.httpPutResponseHopLimit,
        HttpProtocolIpv6: metadata.httpProtocolIpv6,
        InstanceMetadataTags: metadata.instanceMetadataTags,
      }),
    );
  }

  async function setDetailedMonitoring(instanceId: string, enabled: boolean): Promise<void> {
    const command = enabled
      ? new MonitorInstancesCommand({ InstanceIds: [instanceId] })
      : new UnmonitorInstancesCommand({ InstanceIds: [instanceId] });
    await getClient().send(command);
  }

  /** Associates, replaces or removes the instance profile, whichever the change needs. */
  async function setIamInstanceProfile(
    instanceId: string,
    instanceProfileArn: string | null,
  ): Promise<void> {
    const response = await getClient().send(
      new DescribeIamInstanceProfileAssociationsCommand({
        Filters: idFilter('instance-id', [instanceId]),
      }),
    );
    const current = (response.IamInstanceProfileAssociations ?? []).find((association) =>
      ACTIVE_ASSOCIATION_STATES.has(association.State ?? ''),
    );
    if (instanceProfileArn === null) {
      if (current?.AssociationId) {
        await getClient().send(
          new DisassociateIamInstanceProfileCommand({ AssociationId: current.AssociationId }),
        );
      }
      return;
    }
    const profile = { Arn: instanceProfileArn };
    if (current?.AssociationId) {
      await getClient().send(
        new ReplaceIamInstanceProfileAssociationCommand({
          AssociationId: current.AssociationId,
          IamInstanceProfile: profile,
        }),
      );
      return;
    }
    await getClient().send(
      new AssociateIamInstanceProfileCommand({
        InstanceId: instanceId,
        IamInstanceProfile: profile,
      }),
    );
  }

  async function getConsoleOutput(instanceId: string): Promise<ConsoleOutput> {
    const response = await getClient().send(
      new GetConsoleOutputCommand({ InstanceId: instanceId, Latest: true }),
    );
    return { output: decodeBase64(response.Output), timestamp: toIsoTime(response.Timestamp) };
  }

  /** The screenshot as base64 JPEG data. */
  async function getScreenshot(instanceId: string): Promise<string> {
    const response = await getClient().send(
      new GetConsoleScreenshotCommand({ InstanceId: instanceId, WakeUp: true }),
    );
    return response.ImageData ?? '';
  }

  async function listSecurityGroupRules(instanceId: string): Promise<InstanceSecurityGroupRule[]> {
    const { instance } = await findInstance(instanceId);
    const groupIds = (instance.SecurityGroups ?? []).flatMap((group) =>
      group.GroupId ? [group.GroupId] : [],
    );
    if (groupIds.length === 0) return [];
    const rules: InstanceSecurityGroupRule[] = [];
    const pages = paginateDescribeSecurityGroupRules(
      { client: getClient() },
      { Filters: idFilter('group-id', groupIds) },
    );
    for await (const page of pages) {
      rules.push(...(page.SecurityGroupRules ?? []).map(toInstanceSecurityGroupRule));
    }
    return rules;
  }

  async function listBlockDevices(instanceId: string): Promise<InstanceBlockDevice[]> {
    const { instance } = await findInstance(instanceId);
    const volumeIds = (instance.BlockDeviceMappings ?? []).flatMap((mapping) =>
      mapping.Ebs?.VolumeId ? [mapping.Ebs.VolumeId] : [],
    );
    return toInstanceBlockDevices(instance, await describeVolumes(volumeIds));
  }

  return {
    listInstances,
    getInstance,
    startInstances,
    stopInstances,
    rebootInstances,
    terminateInstances,
    listOwnedVolumes,
    deleteVolumesOfEnded,
    getUserData,
    setUserData,
    setInstanceType,
    setTerminationProtection,
    setShutdownBehavior,
    setSourceDestCheck,
    setSecurityGroups,
    setMetadataOptions,
    setDetailedMonitoring,
    setIamInstanceProfile,
    listInstanceProfiles,
    getConsoleOutput,
    getScreenshot,
    listSecurityGroupRules,
    listBlockDevices,
  };
}

export type InstancesService = ReturnType<typeof createInstancesService>;
