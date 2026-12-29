import type {
  _InstanceType,
  BlockDeviceMapping,
  InstanceNetworkInterfaceSpecification,
  LaunchTemplateBlockDeviceMapping,
  LaunchTemplateBlockDeviceMappingRequest,
  LaunchTemplateInstanceMarketOptionsRequest,
  LaunchTemplateInstanceNetworkInterfaceSpecification,
  LaunchTemplateInstanceNetworkInterfaceSpecificationRequest,
  LaunchTemplateTagSpecification,
  LaunchTemplateTagSpecificationRequest,
  RequestLaunchTemplateData,
  ResponseLaunchTemplateData,
  RunInstancesRequest,
  TagSpecification,
} from '@aws-sdk/client-ec2';
import { z } from 'zod';
import { type Ec2Tag, toTags } from '../ec2-mappers.js';
import {
  type LaunchTemplateOtherSetting,
  toListedAddresses,
  toOtherInterfaceSettings,
  toOtherSettings,
} from './other-settings.js';

/** Family, a dot, then the size: t3.micro, m7i-flex.large, u-6tb1.112xlarge. */
const INSTANCE_TYPE_PATTERN = /^[a-z0-9-]+\.[a-z0-9-]+$/;
const HOST_ID_PATTERN = /^h-[0-9a-f]+$/;
/** An AMI ID, or the Systems Manager parameter that a launch template can name instead. */
const IMAGE_ID_PATTERN = /^(ami-[0-9a-f]+|resolve:ssm:\S+)$/;
const BASE64_PATTERN = /^[A-Za-z0-9+/]*={0,2}$/;
// EC2 limits: 16 KB of user data before encoding, hop limit 1-64, 50 tags, 5 security groups
const MAX_USER_DATA_BYTES = 16 * 1024;
const BASE64_GROUP_BYTES = 3;
const BASE64_GROUP_CHARS = 4;
const MAX_USER_DATA_BASE64_LENGTH =
  Math.ceil(MAX_USER_DATA_BYTES / BASE64_GROUP_BYTES) * BASE64_GROUP_CHARS;
const MIN_HOP_LIMIT = 1;
const MAX_HOP_LIMIT = 64;
const MAX_TAGS = 50;
const MAX_TAG_KEY_LENGTH = 127;
const MAX_TAG_VALUE_LENGTH = 256;
const MAX_SECURITY_GROUPS = 5;
const MAX_NAME_LENGTH = 255;
const MAX_INSTANCE_TYPE_LENGTH = 64;
const MAX_VOLUME_SIZE_GIB = 65_536;
/** A Nitro instance takes at most 28 attachments: its root volume, one interface and these. */
const MAX_ADDITIONAL_VOLUMES = 26;
const MAX_KMS_KEY_ID_LENGTH = 2048;
/** The console names the instance's first network interface with this index. */
const PRIMARY_DEVICE_INDEX = 0;

/** The resource types the launch forms tag: the instance, its volumes and its interfaces. */
export const LAUNCH_TAG_RESOURCE_TYPES = ['instance', 'volume', 'network-interface'] as const;
export type LaunchTagResourceType = (typeof LAUNCH_TAG_RESOURCE_TYPES)[number];

/** Root volume types; st1 and sc1 cannot be boot volumes. */
const ROOT_VOLUME_TYPES = ['gp3', 'gp2', 'io1', 'io2', 'standard'] as const;
const DATA_VOLUME_TYPES = [...ROOT_VOLUME_TYPES, 'st1', 'sc1'] as const;

const switchSchema = z.enum(['enabled', 'disabled']);
const tagSchema = z.object({
  key: z.string().min(1).max(MAX_TAG_KEY_LENGTH),
  value: z.string().max(MAX_TAG_VALUE_LENGTH),
});

export const securityGroupIdSchema = z
  .string()
  .regex(/^sg-[0-9a-f]+$/, 'Expected a security group ID such as sg-0abc');
export const subnetIdSchema = z
  .string()
  .regex(/^subnet-[0-9a-f]+$/, 'Expected a subnet ID such as subnet-0abc');
export const vpcIdSchema = z
  .string()
  .regex(/^vpc-[0-9a-f]+$/, 'Expected a VPC ID such as vpc-0abc');
export const instanceTypeSchema = z
  .string()
  .max(MAX_INSTANCE_TYPE_LENGTH)
  .regex(INSTANCE_TYPE_PATTERN, 'Expected an instance type such as t3.micro');

/** The position in the source of the form (a template version or an instance); new ones have none. */
const sourceIndexSchema = z.number().int().min(0).optional();

const volumeFields = {
  sourceIndex: sourceIndexSchema,
  deviceName: z.string().min(1).max(MAX_NAME_LENGTH),
  sizeGiB: z.number().int().min(1).max(MAX_VOLUME_SIZE_GIB).optional(),
  iops: z.number().int().positive().optional(),
  throughput: z.number().int().positive().optional(),
  encrypted: z.boolean().optional(),
  /** A key ARN, ID or alias; left out, the volume uses the default key. */
  kmsKeyId: z.string().min(1).max(MAX_KMS_KEY_ID_LENGTH).optional(),
  deleteOnTermination: z.boolean().optional(),
};
const rootVolumeSchema = z.object({
  ...volumeFields,
  volumeType: z.enum(ROOT_VOLUME_TYPES).optional(),
});
const dataVolumeSchema = z.object({
  ...volumeFields,
  volumeType: z.enum(DATA_VOLUME_TYPES).optional(),
  snapshotId: z
    .string()
    .regex(/^snap-[0-9a-f]+$/, 'Expected a snapshot ID such as snap-0abc')
    .optional(),
});

const MAX_INTERFACE_DESCRIPTION_LENGTH = 255;
/** The most any instance type allows, without the primary interface and its primary address. */
const MAX_ADDITIONAL_INTERFACES = 67;
const MAX_SECONDARY_IP_ADDRESSES = 63;
/** No instance type has more ENA queues on one network interface. */
const MAX_ENA_QUEUES = 128;

/** What "Advanced network configuration" sets on one interface. */
const interfaceSchema = z.object({
  sourceIndex: sourceIndexSchema,
  /** Attaches an existing interface, which keeps its own subnet, addresses and groups. */
  networkInterfaceId: z
    .string()
    .regex(/^eni-[0-9a-f]+$/, 'Expected a network interface ID')
    .optional(),
  description: z.string().max(MAX_INTERFACE_DESCRIPTION_LENGTH).optional(),
  interfaceType: z.enum(['interface', 'efa', 'efa-only']).optional(),
  privateIpAddress: z.ipv4('Expected an IPv4 address').optional(),
  secondaryPrivateIpAddressCount: z
    .number()
    .int()
    .min(1)
    .max(MAX_SECONDARY_IP_ADDRESSES)
    .optional(),
  enaExpress: z.boolean().optional(),
  enaExpressUdp: z.boolean().optional(),
  enaQueueCount: z.number().int().min(1).max(MAX_ENA_QUEUES).optional(),
  deleteOnTermination: z.boolean().optional(),
});

const additionalInterfaceSchema = interfaceSchema.extend({
  /** Left out: the subnet of the primary interface. */
  subnetId: subnetIdSchema.optional(),
  securityGroupIds: z.array(securityGroupIdSchema).max(MAX_SECURITY_GROUPS).optional(),
});

const MAX_CORES = 1024;
const MAX_THREADS_PER_CORE = 2;
export const coreCountSchema = z.number().int().min(1).max(MAX_CORES);
export const threadsPerCoreSchema = z.number().int().min(1).max(MAX_THREADS_PER_CORE);
/** "0.05": dollars per instance hour. */
const PRICE_PATTERN = /^\d+(\.\d{1,6})?$/;

const cpuOptionsSchema = z
  .object({
    coreCount: coreCountSchema.optional(),
    threadsPerCore: threadsPerCoreSchema.optional(),
    nestedVirtualization: switchSchema.optional(),
    amdSevSnp: switchSchema.optional(),
  })
  .refine(
    (options) => (options.coreCount === undefined) === (options.threadsPerCore === undefined),
    {
      message: 'Choose both the core count and the threads per core',
    },
  );

/** "Spot instances" as the purchasing option, with what "Customize" sets. */
const spotSchema = z.object({
  maxPrice: z.string().regex(PRICE_PATTERN, 'Expected a price such as 0.05').optional(),
  requestType: z.enum(['one-time', 'persistent']).optional(),
  validUntil: z.iso.datetime().optional(),
  interruptionBehavior: z.enum(['hibernate', 'stop', 'terminate']).optional(),
});

/** Purchasing options that run in reserved capacity; both name their reservation. */
const RESERVED_MARKETS = ['capacity-block', 'interruptible-capacity-reservation'] as const;

/** "open" takes a matching open reservation, "none" avoids them, an ID names the one to use. */
const capacityReservationSchema = z.union([
  z.object({ preference: z.enum(['open', 'none']) }).strict(),
  z
    .object({
      capacityReservationId: z
        .string()
        .regex(/^cr-[0-9a-f]+$/, 'Expected a Capacity Reservation ID such as cr-0abc'),
    })
    .strict(),
]);

/**
 * The settings of a launch or a launch template version, flat as the forms hold them. Every
 * field is optional: a template leaves out what it does not include, and a launch from a
 * template sends only the fields that override it.
 */
export const launchSettingsSchema = z
  .object({
    imageId: z.string().regex(IMAGE_ID_PATTERN, 'Expected an AMI ID such as ami-0abc').optional(),
    instanceType: instanceTypeSchema.optional(),
    keyName: z.string().min(1).max(MAX_NAME_LENGTH).optional(),
    securityGroupIds: z.array(securityGroupIdSchema).max(MAX_SECURITY_GROUPS).optional(),
    subnetId: subnetIdSchema.optional(),
    availabilityZone: z.string().min(1).max(MAX_NAME_LENGTH).optional(),
    /** Set when the form chose; written as network interface 0. */
    associatePublicIpAddress: z.boolean().optional(),
    /**
     * The primary network interface. When set, even empty, the subnet, the security groups and the
     * public IP choice go on it instead of on the instance.
     */
    primaryInterface: interfaceSchema.optional(),
    additionalInterfaces: z
      .array(additionalInterfaceSchema)
      .max(MAX_ADDITIONAL_INTERFACES)
      .optional(),
    placementGroupName: z.string().min(1).max(MAX_NAME_LENGTH).optional(),
    tenancy: z.enum(['default', 'dedicated', 'host']).optional(),
    /** The Dedicated Host of the tenancy "host". */
    hostId: z.string().regex(HOST_ID_PATTERN, 'Expected a Dedicated Host ID').optional(),
    rootVolume: rootVolumeSchema.optional(),
    /** The volumes besides the root one, each on a device name of its own. */
    additionalVolumes: z.array(dataVolumeSchema).max(MAX_ADDITIONAL_VOLUMES).optional(),
    tagSpecifications: z
      .array(
        z.object({
          resourceType: z.enum(LAUNCH_TAG_RESOURCE_TYPES),
          tags: z.array(tagSchema).min(1).max(MAX_TAGS),
        }),
      )
      .optional(),
    iamInstanceProfileArn: z
      .string()
      .startsWith('arn:', 'Expected an instance profile ARN')
      .optional(),
    shutdownBehavior: z.enum(['stop', 'terminate']).optional(),
    hibernation: z.boolean().optional(),
    terminationProtection: z.boolean().optional(),
    stopProtection: z.boolean().optional(),
    monitoring: z.boolean().optional(),
    hostnameOptions: z
      .object({
        hostnameType: z.enum(['ip-name', 'resource-name']).optional(),
        resourceNameDnsARecord: z.boolean().optional(),
        resourceNameDnsAaaaRecord: z.boolean().optional(),
      })
      .optional(),
    autoRecovery: z.enum(['default', 'disabled']).optional(),
    cpuCredits: z.enum(['standard', 'unlimited']).optional(),
    ebsOptimized: z.boolean().optional(),
    bandwidthWeighting: z.enum(['default', 'vpc-1', 'ebs-1']).optional(),
    /** Set: launch as Spot Instances. */
    spot: spotSchema.optional(),
    /** The purchasing option when it is not Spot; `spot` wins when both are set. */
    reservedMarket: z.enum(RESERVED_MARKETS).optional(),
    capacityReservation: capacityReservationSchema.optional(),
    nitroEnclave: z.boolean().optional(),
    cpuOptions: cpuOptionsSchema.optional(),
    metadataOptions: z
      .object({
        httpEndpoint: switchSchema.optional(),
        httpProtocolIpv6: switchSchema.optional(),
        httpTokens: z.enum(['optional', 'required']).optional(),
        httpPutResponseHopLimit: z.number().int().min(MIN_HOP_LIMIT).max(MAX_HOP_LIMIT).optional(),
        instanceMetadataTags: switchSchema.optional(),
      })
      .optional(),
    /** Base64, as EC2 stores it. */
    userData: z
      .string()
      .max(MAX_USER_DATA_BASE64_LENGTH, 'User data is limited to 16 KB')
      .regex(BASE64_PATTERN, 'Expected base64-encoded user data')
      .optional(),
  })
  .refine((settings) => !settings.hostId || settings.tenancy === 'host', {
    message: 'A Dedicated Host needs the tenancy "host"',
    path: ['hostId'],
  });

export type LaunchSettingsInput = z.infer<typeof launchSettingsSchema>;

export interface LaunchTemplateNetworkInterface {
  deviceIndex: number | null;
  networkInterfaceId: string | null;
  subnetId: string | null;
  groupIds: string[];
  associatePublicIpAddress: boolean | null;
  deleteOnTermination: boolean | null;
  description: string | null;
  interfaceType: string | null;
  privateIpAddress: string | null;
  secondaryPrivateIpAddressCount: number | null;
  enaExpress: boolean | null;
  enaExpressUdp: boolean | null;
  enaQueueCount: number | null;
  /** The addresses and prefixes that the template lists one by one; they belong to the subnet. */
  listedAddresses: string[];
  otherSettings: LaunchTemplateOtherSetting[];
}

export interface LaunchTemplateBlockDevice {
  deviceName: string | null;
  snapshotId: string | null;
  volumeSizeGiB: number | null;
  volumeType: string | null;
  iops: number | null;
  throughput: number | null;
  encrypted: boolean | null;
  kmsKeyId: string | null;
  deleteOnTermination: boolean | null;
  /** False for an instance store volume, or a device that the template takes out of the AMI. */
  isEbs: boolean;
}

export interface LaunchTemplateTagSpecificationSummary {
  resourceType: string;
  tags: Ec2Tag[];
}

export interface LaunchTemplateMetadataOptions {
  httpEndpoint: string | null;
  httpTokens: string | null;
  httpPutResponseHopLimit: number | null;
  httpProtocolIpv6: string | null;
  instanceMetadataTags: string | null;
}

export interface LaunchTemplateHostnameOptions {
  hostnameType: string | null;
  resourceNameDnsARecord: boolean | null;
  resourceNameDnsAaaaRecord: boolean | null;
}

export interface LaunchTemplateCpuOptions {
  coreCount: number | null;
  threadsPerCore: number | null;
  nestedVirtualization: string | null;
  amdSevSnp: string | null;
}

export interface LaunchTemplateSpotOptions {
  maxPrice: string | null;
  requestType: string | null;
  validUntil: string | null;
  interruptionBehavior: string | null;
}

/** A template version's data; null and empty values are not included in the template. */
export interface LaunchTemplateData {
  imageId: string | null;
  instanceType: string | null;
  keyName: string | null;
  /** The top-level groups, or those of network interface 0. */
  securityGroupIds: string[];
  /** Groups given by name (default VPC only). */
  securityGroupNames: string[];
  /** The subnet of network interface 0. */
  subnetId: string | null;
  associatePublicIpAddress: boolean | null;
  availabilityZone: string | null;
  placementGroupName: string | null;
  tenancy: string | null;
  hostId: string | null;
  networkInterfaces: LaunchTemplateNetworkInterface[];
  blockDevices: LaunchTemplateBlockDevice[];
  tagSpecifications: LaunchTemplateTagSpecificationSummary[];
  iamInstanceProfileArn: string | null;
  iamInstanceProfileName: string | null;
  shutdownBehavior: string | null;
  hibernation: boolean | null;
  terminationProtection: boolean | null;
  stopProtection: boolean | null;
  monitoring: boolean | null;
  ebsOptimized: boolean | null;
  /** standard or unlimited. */
  creditSpecification: string | null;
  hostnameOptions: LaunchTemplateHostnameOptions | null;
  autoRecovery: string | null;
  bandwidthWeighting: string | null;
  nitroEnclave: boolean | null;
  cpuOptions: LaunchTemplateCpuOptions | null;
  /** spot, capacity-block or interruptible-capacity-reservation. */
  instanceMarketType: string | null;
  spotOptions: LaunchTemplateSpotOptions | null;
  /** open, none or capacity-reservations-only. */
  capacityReservationPreference: string | null;
  capacityReservationId: string | null;
  metadataOptions: LaunchTemplateMetadataOptions | null;
  /** Base64, as stored. */
  userData: string | null;
  otherSettings: LaunchTemplateOtherSetting[];
}

function primaryInterfaceOf<Interface extends { DeviceIndex?: number }>(
  interfaces: readonly Interface[] | undefined,
): Interface | undefined {
  return interfaces?.find(
    (item) => (item.DeviceIndex ?? PRIMARY_DEVICE_INDEX) === PRIMARY_DEVICE_INDEX,
  );
}

function toNetworkInterface(
  item: LaunchTemplateInstanceNetworkInterfaceSpecification,
): LaunchTemplateNetworkInterface {
  return {
    deviceIndex: item.DeviceIndex ?? null,
    networkInterfaceId: item.NetworkInterfaceId ?? null,
    subnetId: item.SubnetId ?? null,
    groupIds: item.Groups ?? [],
    associatePublicIpAddress: item.AssociatePublicIpAddress ?? null,
    deleteOnTermination: item.DeleteOnTermination ?? null,
    description: item.Description ?? null,
    interfaceType: item.InterfaceType ?? null,
    privateIpAddress: item.PrivateIpAddress ?? null,
    secondaryPrivateIpAddressCount: item.SecondaryPrivateIpAddressCount ?? null,
    enaExpress: item.EnaSrdSpecification?.EnaSrdEnabled ?? null,
    enaExpressUdp: item.EnaSrdSpecification?.EnaSrdUdpSpecification?.EnaSrdUdpEnabled ?? null,
    enaQueueCount: item.EnaQueueCount ?? null,
    listedAddresses: toListedAddresses(item),
    otherSettings: toOtherInterfaceSettings(item),
  };
}

function toBlockDevice(mapping: LaunchTemplateBlockDeviceMapping): LaunchTemplateBlockDevice {
  return {
    deviceName: mapping.DeviceName ?? null,
    snapshotId: mapping.Ebs?.SnapshotId ?? null,
    volumeSizeGiB: mapping.Ebs?.VolumeSize ?? null,
    volumeType: mapping.Ebs?.VolumeType ?? null,
    iops: mapping.Ebs?.Iops ?? null,
    throughput: mapping.Ebs?.Throughput ?? null,
    encrypted: mapping.Ebs?.Encrypted ?? null,
    kmsKeyId: mapping.Ebs?.KmsKeyId ?? null,
    deleteOnTermination: mapping.Ebs?.DeleteOnTermination ?? null,
    isEbs: mapping.VirtualName === undefined && mapping.NoDevice === undefined,
  };
}

function toHostnameOptions(
  options: ResponseLaunchTemplateData['PrivateDnsNameOptions'],
): LaunchTemplateHostnameOptions | null {
  if (!options) return null;
  return {
    hostnameType: options.HostnameType ?? null,
    resourceNameDnsARecord: options.EnableResourceNameDnsARecord ?? null,
    resourceNameDnsAaaaRecord: options.EnableResourceNameDnsAAAARecord ?? null,
  };
}

function toCpuOptions(
  options: ResponseLaunchTemplateData['CpuOptions'],
): LaunchTemplateCpuOptions | null {
  if (!options) return null;
  return {
    coreCount: options.CoreCount ?? null,
    threadsPerCore: options.ThreadsPerCore ?? null,
    nestedVirtualization: options.NestedVirtualization ?? null,
    amdSevSnp: options.AmdSevSnp ?? null,
  };
}

function toSpotOptions(
  options: ResponseLaunchTemplateData['InstanceMarketOptions'],
): LaunchTemplateSpotOptions | null {
  if (options?.MarketType !== 'spot') return null;
  return {
    maxPrice: options.SpotOptions?.MaxPrice ?? null,
    requestType: options.SpotOptions?.SpotInstanceType ?? null,
    validUntil: options.SpotOptions?.ValidUntil?.toISOString() ?? null,
    interruptionBehavior: options.SpotOptions?.InstanceInterruptionBehavior ?? null,
  };
}

function toTagSpecificationSummary(
  specification: LaunchTemplateTagSpecification,
): LaunchTemplateTagSpecificationSummary {
  return { resourceType: specification.ResourceType ?? '', tags: toTags(specification.Tags) };
}

export function toLaunchTemplateData(data: ResponseLaunchTemplateData = {}): LaunchTemplateData {
  const primary = primaryInterfaceOf(data.NetworkInterfaces);
  const metadata = data.MetadataOptions;
  return {
    imageId: data.ImageId ?? null,
    instanceType: data.InstanceType ?? null,
    keyName: data.KeyName ?? null,
    securityGroupIds: [...new Set([...(data.SecurityGroupIds ?? []), ...(primary?.Groups ?? [])])],
    securityGroupNames: data.SecurityGroups ?? [],
    subnetId: primary?.SubnetId ?? null,
    associatePublicIpAddress: primary?.AssociatePublicIpAddress ?? null,
    availabilityZone: data.Placement?.AvailabilityZone ?? null,
    placementGroupName: data.Placement?.GroupName ?? null,
    tenancy: data.Placement?.Tenancy ?? null,
    hostId: data.Placement?.HostId ?? null,
    networkInterfaces: (data.NetworkInterfaces ?? []).map(toNetworkInterface),
    blockDevices: (data.BlockDeviceMappings ?? []).map(toBlockDevice),
    tagSpecifications: (data.TagSpecifications ?? []).map(toTagSpecificationSummary),
    iamInstanceProfileArn: data.IamInstanceProfile?.Arn ?? null,
    iamInstanceProfileName: data.IamInstanceProfile?.Name ?? null,
    shutdownBehavior: data.InstanceInitiatedShutdownBehavior ?? null,
    hibernation: data.HibernationOptions?.Configured ?? null,
    terminationProtection: data.DisableApiTermination ?? null,
    stopProtection: data.DisableApiStop ?? null,
    monitoring: data.Monitoring?.Enabled ?? null,
    ebsOptimized: data.EbsOptimized ?? null,
    creditSpecification: data.CreditSpecification?.CpuCredits ?? null,
    hostnameOptions: toHostnameOptions(data.PrivateDnsNameOptions),
    autoRecovery: data.MaintenanceOptions?.AutoRecovery ?? null,
    bandwidthWeighting: data.NetworkPerformanceOptions?.BandwidthWeighting ?? null,
    nitroEnclave: data.EnclaveOptions?.Enabled ?? null,
    cpuOptions: toCpuOptions(data.CpuOptions),
    instanceMarketType: data.InstanceMarketOptions?.MarketType ?? null,
    spotOptions: toSpotOptions(data.InstanceMarketOptions),
    capacityReservationPreference:
      data.CapacityReservationSpecification?.CapacityReservationPreference ?? null,
    capacityReservationId:
      data.CapacityReservationSpecification?.CapacityReservationTarget?.CapacityReservationId ??
      null,
    metadataOptions: metadata
      ? {
          httpEndpoint: metadata.HttpEndpoint ?? null,
          httpTokens: metadata.HttpTokens ?? null,
          httpPutResponseHopLimit: metadata.HttpPutResponseHopLimit ?? null,
          httpProtocolIpv6: metadata.HttpProtocolIpv6 ?? null,
          instanceMetadataTags: metadata.InstanceMetadataTags ?? null,
        }
      : null,
    userData: data.UserData ?? null,
    otherSettings: toOtherSettings(data),
  };
}

function toSdkTags(tags: readonly Ec2Tag[]) {
  return tags.map((tag) => ({ Key: tag.key, Value: tag.value }));
}

type VolumeInput = z.infer<typeof rootVolumeSchema> | z.infer<typeof dataVolumeSchema>;

function toBlockDeviceRequest(
  volume: VolumeInput,
): LaunchTemplateBlockDeviceMappingRequest & BlockDeviceMapping {
  return {
    DeviceName: volume.deviceName,
    Ebs: {
      SnapshotId: 'snapshotId' in volume ? volume.snapshotId : undefined,
      VolumeSize: volume.sizeGiB,
      VolumeType: volume.volumeType,
      Iops: volume.iops,
      Throughput: volume.throughput,
      Encrypted: volume.encrypted,
      KmsKeyId: volume.kmsKeyId,
      DeleteOnTermination: volume.deleteOnTermination,
    },
  };
}

function toBlockDeviceRequests(settings: LaunchSettingsInput) {
  const volumes: VolumeInput[] = [
    ...(settings.rootVolume ? [settings.rootVolume] : []),
    ...(settings.additionalVolumes ?? []),
  ];
  return volumes.length > 0 ? volumes.map(toBlockDeviceRequest) : undefined;
}

function toPlacement(settings: LaunchSettingsInput) {
  const { availabilityZone, placementGroupName, tenancy, hostId } = settings;
  if (!availabilityZone && !placementGroupName && !tenancy) return undefined;
  return {
    AvailabilityZone: availabilityZone,
    GroupName: placementGroupName,
    Tenancy: tenancy,
    HostId: hostId,
  };
}

function toMetadataOptions(metadata: LaunchSettingsInput['metadataOptions']) {
  if (!metadata) return undefined;
  return {
    HttpEndpoint: metadata.httpEndpoint,
    HttpProtocolIpv6: metadata.httpProtocolIpv6,
    HttpTokens: metadata.httpTokens,
    HttpPutResponseHopLimit: metadata.httpPutResponseHopLimit,
    InstanceMetadataTags: metadata.instanceMetadataTags,
  };
}

function toMarketOptions({
  spot,
  reservedMarket,
}: LaunchSettingsInput): LaunchTemplateInstanceMarketOptionsRequest | undefined {
  if (!spot) return reservedMarket ? { MarketType: reservedMarket } : undefined;
  const options = withoutUndefined({
    MaxPrice: spot.maxPrice,
    SpotInstanceType: spot.requestType,
    ValidUntil: spot.validUntil ? new Date(spot.validUntil) : undefined,
    InstanceInterruptionBehavior: spot.interruptionBehavior,
  });
  return {
    MarketType: 'spot',
    SpotOptions: Object.keys(options).length > 0 ? options : undefined,
  };
}

function toCapacityReservationSpecification(setting: LaunchSettingsInput['capacityReservation']) {
  if (!setting) return undefined;
  return 'preference' in setting
    ? { CapacityReservationPreference: setting.preference }
    : {
        CapacityReservationTarget: { CapacityReservationId: setting.capacityReservationId },
      };
}

function toTagSpecificationRequests(
  specifications: LaunchSettingsInput['tagSpecifications'],
): Array<LaunchTemplateTagSpecificationRequest & TagSpecification> | undefined {
  if (!specifications?.length) return undefined;
  return specifications.map((specification) => ({
    ResourceType: specification.resourceType,
    Tags: toSdkTags(specification.tags),
  }));
}

/** The fields RunInstances and a launch template version have in common. */
function toCommonFields(settings: LaunchSettingsInput) {
  return {
    ImageId: settings.imageId,
    // The SDK's union lags behind the emulator's catalog; the schema checks the shape
    InstanceType: settings.instanceType as _InstanceType | undefined,
    KeyName: settings.keyName,
    Placement: toPlacement(settings),
    BlockDeviceMappings: toBlockDeviceRequests(settings),
    TagSpecifications: toTagSpecificationRequests(settings.tagSpecifications),
    IamInstanceProfile: settings.iamInstanceProfileArn
      ? { Arn: settings.iamInstanceProfileArn }
      : undefined,
    InstanceInitiatedShutdownBehavior: settings.shutdownBehavior,
    HibernationOptions:
      settings.hibernation === undefined ? undefined : { Configured: settings.hibernation },
    DisableApiTermination: settings.terminationProtection,
    DisableApiStop: settings.stopProtection,
    PrivateDnsNameOptions: settings.hostnameOptions
      ? {
          HostnameType: settings.hostnameOptions.hostnameType,
          EnableResourceNameDnsARecord: settings.hostnameOptions.resourceNameDnsARecord,
          EnableResourceNameDnsAAAARecord: settings.hostnameOptions.resourceNameDnsAaaaRecord,
        }
      : undefined,
    MaintenanceOptions: settings.autoRecovery ? { AutoRecovery: settings.autoRecovery } : undefined,
    CreditSpecification: settings.cpuCredits ? { CpuCredits: settings.cpuCredits } : undefined,
    EbsOptimized: settings.ebsOptimized,
    NetworkPerformanceOptions: settings.bandwidthWeighting
      ? { BandwidthWeighting: settings.bandwidthWeighting }
      : undefined,
    InstanceMarketOptions: toMarketOptions(settings),
    CapacityReservationSpecification: toCapacityReservationSpecification(
      settings.capacityReservation,
    ),
    EnclaveOptions:
      settings.nitroEnclave === undefined ? undefined : { Enabled: settings.nitroEnclave },
    CpuOptions: settings.cpuOptions
      ? {
          CoreCount: settings.cpuOptions.coreCount,
          ThreadsPerCore: settings.cpuOptions.threadsPerCore,
          NestedVirtualization: settings.cpuOptions.nestedVirtualization,
          AmdSevSnp: settings.cpuOptions.amdSevSnp,
        }
      : undefined,
    Monitoring: settings.monitoring === undefined ? undefined : { Enabled: settings.monitoring },
    MetadataOptions: toMetadataOptions(settings.metadataOptions),
    UserData: settings.userData,
  };
}

/** Drops the undefined fields, so "not included" never reaches the request. */
function withoutUndefined<Value extends object>(value: Value): Value {
  return Object.fromEntries(
    Object.entries(value).filter(([, field]) => field !== undefined),
  ) as Value;
}

type InterfaceRequest = LaunchTemplateInstanceNetworkInterfaceSpecificationRequest &
  InstanceNetworkInterfaceSpecification;

/** Interface numbers follow the order of the settings: 0 is the primary interface. */
function toInterfaceRequest(
  deviceIndex: number,
  networkInterface: z.infer<typeof additionalInterfaceSchema>,
  associatePublicIpAddress?: boolean,
): InterfaceRequest {
  const { networkInterfaceId, enaExpress, enaExpressUdp } = networkInterface;
  // An existing interface has its subnet, groups and addresses; EC2 refuses to set them here
  if (networkInterfaceId) {
    return { DeviceIndex: deviceIndex, NetworkInterfaceId: networkInterfaceId };
  }
  return withoutUndefined({
    DeviceIndex: deviceIndex,
    SubnetId: networkInterface.subnetId,
    Groups: networkInterface.securityGroupIds,
    AssociatePublicIpAddress: associatePublicIpAddress,
    Description: networkInterface.description,
    InterfaceType: networkInterface.interfaceType,
    PrivateIpAddress: networkInterface.privateIpAddress,
    SecondaryPrivateIpAddressCount: networkInterface.secondaryPrivateIpAddressCount,
    EnaSrdSpecification:
      enaExpress === undefined
        ? undefined
        : {
            EnaSrdEnabled: enaExpress,
            EnaSrdUdpSpecification:
              enaExpressUdp === undefined ? undefined : { EnaSrdUdpEnabled: enaExpressUdp },
          },
    EnaQueueCount: networkInterface.enaQueueCount,
    DeleteOnTermination: networkInterface.deleteOnTermination ?? true,
  });
}

function toInterfaceRequests(settings: LaunchSettingsInput): InterfaceRequest[] {
  const { subnetId, securityGroupIds, associatePublicIpAddress } = settings;
  const primary = { ...settings.primaryInterface, subnetId, securityGroupIds };
  const additional = (settings.additionalInterfaces ?? []).map((networkInterface, index) =>
    toInterfaceRequest(PRIMARY_DEVICE_INDEX + 1 + index, {
      ...networkInterface,
      // All interfaces must be in one zone, which the primary one decides
      subnetId: networkInterface.subnetId ?? subnetId,
    }),
  );
  return [
    toInterfaceRequest(PRIMARY_DEVICE_INDEX, primary, associatePublicIpAddress),
    ...additional,
  ];
}

/** A public IP choice and the advanced network configuration exist only on interfaces. */
function needsInterfaces(settings: LaunchSettingsInput): boolean {
  return (
    settings.associatePublicIpAddress !== undefined ||
    settings.primaryInterface !== undefined ||
    Boolean(settings.additionalInterfaces?.length)
  );
}

/**
 * A template version's data. A subnet or a public IP choice becomes network interface 0 with
 * the security groups on it, as the console writes it ("When you specify a subnet, a network
 * interface is automatically added to your template").
 */
export function toRequestLaunchTemplateData(
  settings: LaunchSettingsInput,
): RequestLaunchTemplateData {
  const usesInterface = settings.subnetId !== undefined || needsInterfaces(settings);
  return withoutUndefined({
    ...toCommonFields(settings),
    SecurityGroupIds: usesInterface ? undefined : settings.securityGroupIds,
    NetworkInterfaces: usesInterface ? toInterfaceRequests(settings) : undefined,
  });
}

/**
 * The RunInstances fields of the settings. With network interfaces, the primary one carries the
 * subnet and the security groups: EC2 refuses them on the instance at the same time.
 */
export function toRunInstancesFields(settings: LaunchSettingsInput): Partial<RunInstancesRequest> {
  const usesInterface = needsInterfaces(settings);
  return withoutUndefined({
    ...toCommonFields(settings),
    SubnetId: usesInterface ? undefined : settings.subnetId,
    SecurityGroupIds: usesInterface ? undefined : settings.securityGroupIds,
    NetworkInterfaces: usesInterface ? toInterfaceRequests(settings) : undefined,
  });
}
