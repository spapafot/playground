/** Mirrors of the DTOs of /api/ec2/network, /api/ec2/tags and /api/ec2/instance-types. */

export interface Ec2Tag {
  key: string;
  value: string;
}

export interface VpcSummary {
  vpcId: string;
  /** The "Name" tag, or null. */
  name: string | null;
  cidrBlock: string | null;
  isDefault: boolean;
  state: string | null;
}

export interface SubnetSummary {
  subnetId: string;
  name: string | null;
  vpcId: string | null;
  availabilityZone: string | null;
  availabilityZoneId: string | null;
  cidrBlock: string | null;
  ipv6CidrBlock?: string | null;
  availableIpAddressCount: number | null;
  defaultForAz: boolean;
  mapPublicIpOnLaunch: boolean;
  state: string | null;
}

export interface AvailabilityZoneSummary {
  zoneName: string;
  zoneId: string | null;
  zoneType: string | null;
  state: string | null;
  regionName: string | null;
}

/** The lookup fields of a security group; the Security Groups area has the full record. */
export interface SecurityGroupOption {
  groupId: string;
  groupName: string;
  description: string;
  vpcId: string | null;
}

/** On-Demand prices as the console words them ("0.0116 USD per Hour"); null when not sold. */
export interface InstanceTypePricing {
  linux: string | null;
  windows: string | null;
  suse: string | null;
  rhel: string | null;
  ubuntuPro: string | null;
}

/** The catalog columns that only the detail panel and the table preferences show. */
export interface InstanceTypeDetails {
  bareMetal: boolean | null;
  hypervisor: string | null;
  cores: number | null;
  /** As the console lists them, for example "1,2". */
  validCores: string | null;
  threadsPerCore: number | null;
  validThreadsPerCore: string | null;
  sustainedClockSpeedGhz: number | null;
  localInstanceStorage: boolean | null;
  storageDiskCount: number | null;
  ebsEncryptionSupport: string | null;
  ebsOptimizationSupport: string | null;
  enaSupport: string | null;
  maximumNetworkInterfaces: number | null;
  ipv4AddressesPerInterface: number | null;
  ipv6AddressesPerInterface: number | null;
  ipv6Support: boolean | null;
  /** For example "cluster, partition, spread". */
  placementGroupStrategies: string | null;
  gpus: number | null;
  fpgas: number | null;
  autoRecoverySupport: boolean | null;
  rebootMigrationSupport: string | null;
  /** For example "ebs, instance-store". */
  rootDeviceTypes: string | null;
  dedicatedHostSupport: boolean | null;
  hibernationSupport: boolean | null;
  burstablePerformanceSupport: boolean | null;
  ebsBaselineBandwidthMbps: number | null;
  ebsBaselineIops: number | null;
  ebsBaselineThroughputMBps: number | null;
  ebsMaximumBandwidthMbps: number | null;
  ebsMaximumIops: number | null;
  ebsMaximumThroughputMBps: number | null;
  ebsMaximumAttachments: number | null;
  enaExpressSupport: boolean | null;
  enaQueuesSupport: boolean | null;
}

/** What the emulator accepts for the type at launch. */
export interface InstanceTypeLaunchSupport {
  validCores: number[];
  validThreadsPerCore: number[];
  nitroEnclaves: boolean;
  nestedVirtualization: boolean;
  amdSevSnp: boolean;
  enaExpress: boolean;
  /** How many ENA queues an interface gets, and can have; null when the number is fixed. */
  enaQueues: { default: number | null; maximum: number } | null;
  elasticFabricAdapter: boolean;
  /** For example "default", "vpc-1" and "ebs-1"; empty when the split cannot be changed. */
  bandwidthWeightings: string[];
}

export interface InstanceTypeSummary {
  instanceType: string;
  family: string;
  size: string;
  /** "catalog" when the console export has the type, otherwise the emulator's own values. */
  source: 'catalog' | 'emulator';
  freeTierEligible: boolean;
  currentGeneration: boolean;
  vcpus: number | null;
  /** For example "x86_64" or "i386, x86_64". */
  architecture: string | null;
  memoryGiB: number | null;
  /** 0 when the type has no instance store, as in the console export. */
  storageGb: number | null;
  storageType: string | null;
  networkPerformance: string | null;
  /** All null for types the catalog does not have. */
  onDemandPricing: InstanceTypePricing;
  /** The emulator's zones that offer the type. */
  availabilityZones: string[];
  details: InstanceTypeDetails;
  launchSupport: InstanceTypeLaunchSupport;
}

export interface InstanceTypeCounts {
  offered: number;
  fromCatalog: number;
  fromEmulator: number;
  catalogOnlySkipped: number;
}

export interface NumberRange {
  min?: number;
  max?: number;
}

/** What an instance type needs to have. A range that is left out lets every type through. */
export interface InstanceTypeSearch {
  architecture?: string;
  cpuManufacturer?: string;
  vcpus?: NumberRange;
  memoryGiB?: NumberRange;
  storageGb?: NumberRange;
  networkGbps?: NumberRange;
}

export interface InstanceTypeList {
  instanceTypes: InstanceTypeSummary[];
  counts: InstanceTypeCounts;
}
