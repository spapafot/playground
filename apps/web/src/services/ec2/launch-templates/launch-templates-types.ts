/**
 * Mirrors of the DTOs of /api/ec2/launch-templates
 * (apps/api/src/services/ec2/launch-templates/launch-settings.ts and launch-templates-service.ts).
 */
import type { BandwidthWeighting } from '../instances/instances-types';
import type { Ec2Tag } from '../shared/ec2-shared-types';
import type { VolumeTypeName } from '../volumes/volumes-types';

export type LaunchTagResourceType = 'instance' | 'volume' | 'network-interface';
export type RootVolumeType = 'gp3' | 'gp2' | 'io1' | 'io2' | 'standard';
export type Switch = 'enabled' | 'disabled';

interface VolumeInput {
  /** The position in the source of the form; a new volume has none. */
  sourceIndex?: number;
  deviceName: string;
  sizeGiB?: number;
  iops?: number;
  throughput?: number;
  encrypted?: boolean;
  /** A key ARN, ID or alias; left out, the volume uses the default key. */
  kmsKeyId?: string;
  deleteOnTermination?: boolean;
}

export interface RootVolumeInput extends VolumeInput {
  volumeType?: RootVolumeType;
}

export interface DataVolumeInput extends VolumeInput {
  volumeType?: VolumeTypeName;
  snapshotId?: string;
}

/** One interface of "Advanced network configuration"; the primary one has no subnet or groups. */
export interface NetworkInterfaceInput {
  /** The position in the source of the form; a new interface has none. */
  sourceIndex?: number;
  networkInterfaceId?: string;
  description?: string;
  subnetId?: string;
  securityGroupIds?: string[];
  privateIpAddress?: string;
  secondaryPrivateIpAddressCount?: number;
  interfaceType?: 'interface' | 'efa' | 'efa-only';
  enaExpress?: boolean;
  enaExpressUdp?: boolean;
  enaQueueCount?: number;
  deleteOnTermination?: boolean;
}

/**
 * The settings of a launch or a template version, flat as the forms hold them. A left-out field
 * is not included in the template, or has the default of EC2 in a launch.
 */
export interface LaunchSettingsInput {
  imageId?: string;
  instanceType?: string;
  keyName?: string;
  securityGroupIds?: string[];
  subnetId?: string;
  availabilityZone?: string;
  associatePublicIpAddress?: boolean;
  /** Set, even empty: the subnet, groups and public IP go on this network interface. */
  primaryInterface?: NetworkInterfaceInput;
  additionalInterfaces?: NetworkInterfaceInput[];
  placementGroupName?: string;
  tenancy?: 'default' | 'dedicated' | 'host';
  hostId?: string;
  rootVolume?: RootVolumeInput;
  additionalVolumes?: DataVolumeInput[];
  tagSpecifications?: Array<{ resourceType: LaunchTagResourceType; tags: Ec2Tag[] }>;
  iamInstanceProfileArn?: string;
  shutdownBehavior?: 'stop' | 'terminate';
  hibernation?: boolean;
  terminationProtection?: boolean;
  stopProtection?: boolean;
  monitoring?: boolean;
  hostnameOptions?: {
    hostnameType?: 'ip-name' | 'resource-name';
    resourceNameDnsARecord?: boolean;
    resourceNameDnsAaaaRecord?: boolean;
  };
  autoRecovery?: 'default' | 'disabled';
  cpuCredits?: 'standard' | 'unlimited';
  ebsOptimized?: boolean;
  bandwidthWeighting?: BandwidthWeighting;
  /** Set: launch as Spot Instances. */
  spot?: {
    maxPrice?: string;
    requestType?: 'one-time' | 'persistent';
    validUntil?: string;
    interruptionBehavior?: 'hibernate' | 'stop' | 'terminate';
  };
  /** The purchasing option when it is not Spot. */
  reservedMarket?: 'capacity-block' | 'interruptible-capacity-reservation';
  capacityReservation?: { preference: 'open' | 'none' } | { capacityReservationId: string };
  nitroEnclave?: boolean;
  cpuOptions?: {
    coreCount?: number;
    threadsPerCore?: number;
    nestedVirtualization?: Switch;
    amdSevSnp?: Switch;
  };
  metadataOptions?: {
    httpEndpoint?: Switch;
    httpProtocolIpv6?: Switch;
    httpTokens?: 'optional' | 'required';
    httpPutResponseHopLimit?: number;
    instanceMetadataTags?: Switch;
  };
  /** Base64, as EC2 stores it. */
  userData?: string;
}

/** The "Create security group" choice: a launch-wizard-<n> group with the checked rules. */
export interface WizardSecurityGroupInput {
  groupName: string;
  description: string;
  vpcId: string;
  ingress: Array<{ port: number; cidr: string }>;
}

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

/** A stored setting that the forms have no field for. The API keeps it as it is. */
export interface LaunchTemplateOtherSetting {
  /** The EC2 name, such as KernelId or Placement.PartitionNumber. */
  name: string;
  /** The device or the resource type it is set for. */
  of: string | null;
  value: string;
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

export interface LaunchTemplateMetadataOptions {
  httpEndpoint: string | null;
  httpTokens: string | null;
  httpPutResponseHopLimit: number | null;
  httpProtocolIpv6: string | null;
  instanceMetadataTags: string | null;
}

/** A template version's data; null and empty values are not included. */
export interface LaunchTemplateData {
  imageId: string | null;
  instanceType: string | null;
  keyName: string | null;
  securityGroupIds: string[];
  securityGroupNames: string[];
  subnetId: string | null;
  associatePublicIpAddress: boolean | null;
  availabilityZone: string | null;
  placementGroupName: string | null;
  tenancy: string | null;
  hostId: string | null;
  networkInterfaces: LaunchTemplateNetworkInterface[];
  blockDevices: LaunchTemplateBlockDevice[];
  tagSpecifications: Array<{ resourceType: string; tags: Ec2Tag[] }>;
  iamInstanceProfileArn: string | null;
  iamInstanceProfileName: string | null;
  shutdownBehavior: string | null;
  hibernation: boolean | null;
  terminationProtection: boolean | null;
  stopProtection: boolean | null;
  monitoring: boolean | null;
  ebsOptimized: boolean | null;
  creditSpecification: string | null;
  hostnameOptions: {
    hostnameType: string | null;
    resourceNameDnsARecord: boolean | null;
    resourceNameDnsAaaaRecord: boolean | null;
  } | null;
  autoRecovery: string | null;
  bandwidthWeighting: string | null;
  nitroEnclave: boolean | null;
  cpuOptions: {
    coreCount: number | null;
    threadsPerCore: number | null;
    nestedVirtualization: string | null;
    amdSevSnp: string | null;
  } | null;
  /** spot, capacity-block or interruptible-capacity-reservation. */
  instanceMarketType: string | null;
  spotOptions: {
    maxPrice: string | null;
    requestType: string | null;
    validUntil: string | null;
    interruptionBehavior: string | null;
  } | null;
  /** open, none or capacity-reservations-only. */
  capacityReservationPreference: string | null;
  capacityReservationId: string | null;
  metadataOptions: LaunchTemplateMetadataOptions | null;
  userData: string | null;
  otherSettings: LaunchTemplateOtherSetting[];
}

export interface LaunchTemplateSummary {
  launchTemplateId: string;
  launchTemplateName: string;
  defaultVersionNumber: number | null;
  latestVersionNumber: number | null;
  createTime: string | null;
  createdBy: string | null;
  tags: Ec2Tag[];
}

export interface LaunchTemplateVersionSummary {
  launchTemplateId: string;
  launchTemplateName: string;
  versionNumber: number;
  versionDescription: string | null;
  defaultVersion: boolean;
  createTime: string | null;
  createdBy: string | null;
  data: LaunchTemplateData;
}

export interface LaunchTemplateDetail extends LaunchTemplateSummary {
  /** Newest first. */
  versions: LaunchTemplateVersionSummary[];
}

/**
 * What a form started from, with the settings as the form showed them: the API keeps everything
 * else of the source, because the form has no field for some of its settings.
 */
export interface TemplateSource {
  launchTemplateId: string;
  version: string;
  settings: LaunchSettingsInput;
}

export interface InstanceSource {
  instanceId: string;
  settings: LaunchSettingsInput;
  /** As the API answered it; it refuses the copy of an instance that changed since. */
  loaded: LaunchTemplateData;
}

export type SettingsSource = TemplateSource | InstanceSource;

export interface CreateLaunchTemplateInput {
  launchTemplateName: string;
  versionDescription?: string;
  source?: SettingsSource;
  data: LaunchSettingsInput;
  tags: Ec2Tag[];
  createSecurityGroup?: WizardSecurityGroupInput;
}

export interface CreateLaunchTemplateVersionInput {
  versionDescription?: string;
  source?: TemplateSource;
  data: LaunchSettingsInput;
  createSecurityGroup?: WizardSecurityGroupInput;
}
