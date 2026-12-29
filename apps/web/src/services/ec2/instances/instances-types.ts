/** Mirrors of the DTOs of /api/ec2/instances (apps/api/src/services/ec2/instances). */

import type { MetricSeries } from '../../../components/MetricChart';
import type { Ec2Tag } from '../shared/ec2-shared-types';

export interface InstanceSecurityGroup {
  groupId: string;
  groupName: string;
}

/** DescribeInstanceStatus values: ok, impaired, initializing, insufficient-data, not-applicable. */
export interface InstanceStatusChecks {
  systemStatus: string | null;
  instanceStatus: string | null;
}

export interface InstanceSummary {
  instanceId: string;
  name: string | null;
  state: string | null;
  instanceType: string | null;
  statusChecks: InstanceStatusChecks | null;
  availabilityZone: string | null;
  publicDnsName: string | null;
  publicIpAddress: string | null;
  privateIpAddress: string | null;
  privateDnsName: string | null;
  elasticIp: string | null;
  ipv6Addresses: string[];
  monitoring: string | null;
  securityGroups: InstanceSecurityGroup[];
  keyName: string | null;
  launchTime: string | null;
  platformDetails: string | null;
  managed: boolean;
  operator: string | null;
  vpcId: string | null;
  subnetId: string | null;
  imageId: string | null;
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

/** The graphed rates of one volume, one series per graph. */
export interface VolumeMetrics {
  volumeId: string;
  metrics: MetricSeries[];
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
  state: string | null;
  httpEndpoint: string | null;
  httpTokens: string | null;
  httpPutResponseHopLimit: number | null;
  httpProtocolIpv6: string | null;
  instanceMetadataTags: string | null;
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
  vcpus: number | null;
  cpuOptions: InstanceCpuCounts | null;
  bootMode: string | null;
  currentInstanceBootMode: string | null;
  usageOperation: string | null;
  kernelId: string | null;
  ramdiskId: string | null;
  lifecycle: string;
  enclaveEnabled: boolean | null;
  capacityReservationId: string | null;
  capacityReservationPreference: string | null;
  metadataOptions: InstanceMetadataOptions | null;
  hostnameType: string | null;
  resourceNameDnsARecord: boolean | null;
  resourceNameDnsAaaaRecord: boolean | null;
  iamRoleName: string | null;
  autoScalingGroupName: string | null;
  sourceDestCheck: boolean | null;
  networkInterfaces: InstanceNetworkInterfaceSummary[];
  elasticIps: InstanceElasticIp[];
  terminationProtection: boolean;
  stopProtection: boolean;
  shutdownBehavior: string | null;
  /** standard or unlimited; null for a type without CPU credits. */
  cpuCredits: string | null;
  autoRecovery: string | null;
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
  ipProtocol: string | null;
  fromPort: number | null;
  toPort: number | null;
  cidrIpv4: string | null;
  cidrIpv6: string | null;
  prefixListId: string | null;
  referencedGroupId: string | null;
  description: string | null;
}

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
  output: string;
  timestamp: string | null;
}

export interface MetadataOptionsInput {
  httpEndpoint: 'enabled' | 'disabled';
  httpTokens: 'optional' | 'required';
  httpPutResponseHopLimit: number;
  httpProtocolIpv6: 'enabled' | 'disabled';
  instanceMetadataTags: 'enabled' | 'disabled';
}

/** EC2 changes both together, on a stopped instance. */
export interface InstanceCpuCounts {
  coreCount: number;
  threadsPerCore: number;
}

export type CpuCredits = 'standard' | 'unlimited';

export interface MaintenanceOptionsInput {
  autoRecovery?: 'default' | 'disabled';
  rebootMigration?: 'default' | 'disabled';
}

export type PlacementTenancy = 'default' | 'dedicated' | 'host';

/** Only what changed: EC2 keeps the tenancy or the placement group when it is left out. */
export interface PlacementInput {
  tenancy?: PlacementTenancy;
  /** null takes the instance out of its placement group. */
  placementGroupName?: string | null;
  partitionNumber?: number;
  hostId?: string;
  affinity?: 'default' | 'host';
}

/** The preference, or the one reservation the instance must run in. */
export type CapacityReservationSettingInput =
  { preference: 'open' | 'none' } | { capacityReservationId: string };

export type HostnameType = 'ip-name' | 'resource-name';

export interface HostnameOptionsInput {
  /** Changes only while the instance is stopped. */
  hostnameType: HostnameType;
  resourceNameDnsARecord: boolean;
  resourceNameDnsAaaaRecord: boolean;
}

export interface InstanceUserData {
  /** Empty when the user data is binary. */
  userData: string;
  isBinary: boolean;
}

export type BandwidthWeighting = 'default' | 'vpc-1' | 'ebs-1';

export interface PasswordData {
  /** Base64 text, encrypted with the key pair's public key; empty when there is no password. */
  encryptedPassword: string;
  timestamp: string | null;
}

/** The Instance state items; each is POST /api/ec2/instances/<action>. */
export type InstanceStateAction = 'stop' | 'start' | 'reboot' | 'hibernate' | 'terminate';
