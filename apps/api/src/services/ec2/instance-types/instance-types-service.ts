import {
  type ArchitectureType,
  type CpuManufacturer,
  type EC2Client,
  type InstanceTypeInfo,
  type LocationType,
  type NetworkInfo,
  paginateDescribeInstanceTypeOfferings,
  paginateDescribeInstanceTypes,
  paginateGetInstanceTypesFromInstanceRequirements,
} from '@aws-sdk/client-ec2';
import {
  type CatalogRow,
  catalogBoolean,
  catalogNumber,
  catalogText,
  instanceTypeCatalog,
} from './instance-types-catalog.js';

const MIB_PER_GIB = 1024;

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

/**
 * What the emulator accepts for a type at launch. It is read from the emulator for every type,
 * because the console export has no such columns or, for the valid cores, other values.
 */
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
  /** Types the emulator offers in the region. */
  offered: number;
  /** Offered types enriched from the catalog. */
  fromCatalog: number;
  /** Offered types the catalog lacks, shown with the emulator's values and no prices. */
  fromEmulator: number;
  /** Catalog types the emulator does not offer; left out of the list. */
  catalogOnlySkipped: number;
}

export interface InstanceTypeList {
  instanceTypes: InstanceTypeSummary[];
  counts: InstanceTypeCounts;
}

export interface NumberRange {
  min?: number;
  max?: number;
}

/** What an instance type needs to have. A range that is left out lets every type through. */
export interface InstanceTypeSearch {
  architecture?: ArchitectureType;
  cpuManufacturer?: CpuManufacturer;
  vcpus?: NumberRange;
  memoryGiB?: NumberRange;
  storageGb?: NumberRange;
  /** Of the baseline bandwidth, not of the bursts that "Up to 5 Gigabit" stands for. */
  networkGbps?: NumberRange;
}

const ALL_ARCHITECTURES: ArchitectureType[] = [
  'i386',
  'x86_64',
  'arm64',
  'x86_64_mac',
  'arm64_mac',
];

function toMiB(gib: number | undefined): number | undefined {
  return gib === undefined ? undefined : Math.round(gib * MIB_PER_GIB);
}

function toSdkRange(range: NumberRange | undefined) {
  return range && { Min: range.min, Max: range.max };
}

function toEnaQueues(network: NetworkInfo | undefined): InstanceTypeLaunchSupport['enaQueues'] {
  const card = network?.NetworkCards?.[0];
  if (
    network?.FlexibleEnaQueuesSupport !== 'supported' ||
    !card?.MaximumEnaQueueCountPerInterface
  ) {
    return null;
  }
  return {
    default: card.DefaultEnaQueueCountPerInterface ?? null,
    maximum: card.MaximumEnaQueueCountPerInterface,
  };
}

function toLaunchSupport(info: InstanceTypeInfo | undefined): InstanceTypeLaunchSupport {
  const features: readonly string[] = info?.ProcessorInfo?.SupportedFeatures ?? [];
  return {
    validCores: info?.VCpuInfo?.ValidCores ?? [],
    validThreadsPerCore: info?.VCpuInfo?.ValidThreadsPerCore ?? [],
    nitroEnclaves: info?.NitroEnclavesSupport === 'supported',
    nestedVirtualization: features.includes('nested-virtualization'),
    amdSevSnp: features.includes('amd-sev-snp'),
    enaExpress: info?.NetworkInfo?.EnaSrdSupported ?? false,
    enaQueues: toEnaQueues(info?.NetworkInfo),
    elasticFabricAdapter: info?.NetworkInfo?.EfaSupported ?? false,
    bandwidthWeightings: info?.NetworkInfo?.BandwidthWeightings ?? [],
  };
}

function splitInstanceType(instanceType: string): { family: string; size: string } {
  const separatorIndex = instanceType.indexOf('.');
  if (separatorIndex === -1) return { family: instanceType, size: '' };
  return {
    family: instanceType.slice(0, separatorIndex),
    size: instanceType.slice(separatorIndex + 1),
  };
}

export function fromCatalogRow(
  instanceType: string,
  row: CatalogRow,
  info: InstanceTypeInfo | undefined,
  availabilityZones: string[],
): InstanceTypeSummary {
  const fallback = splitInstanceType(instanceType);
  return {
    instanceType,
    family: catalogText(row, 'Instance family') ?? fallback.family,
    size: catalogText(row, 'Instance size') ?? fallback.size,
    source: 'catalog',
    freeTierEligible: catalogBoolean(row, 'Free tier eligible') ?? false,
    currentGeneration: catalogBoolean(row, 'Current generation') ?? false,
    vcpus: catalogNumber(row, 'vCPUs'),
    architecture: catalogText(row, 'Architecture'),
    memoryGiB: catalogNumber(row, 'Memory (GiB)'),
    storageGb: catalogNumber(row, 'Storage (GB)'),
    storageType: catalogText(row, 'Storage type'),
    networkPerformance: catalogText(row, 'Network performance'),
    onDemandPricing: {
      linux: catalogText(row, 'On-Demand Linux pricing'),
      windows: catalogText(row, 'On-Demand Windows pricing'),
      suse: catalogText(row, 'On-Demand SUSE pricing'),
      rhel: catalogText(row, 'On-Demand RHEL pricing'),
      ubuntuPro: catalogText(row, 'On-Demand Ubuntu Pro pricing'),
    },
    availabilityZones,
    details: {
      bareMetal: catalogBoolean(row, 'Bare metal'),
      hypervisor: catalogText(row, 'Hypervisor'),
      cores: catalogNumber(row, 'Cores'),
      validCores: catalogText(row, 'Valid cores'),
      threadsPerCore: catalogNumber(row, 'Threads per core'),
      validThreadsPerCore: catalogText(row, 'Valid threads per core'),
      sustainedClockSpeedGhz: catalogNumber(row, 'Sustained clock speed (GHz)'),
      localInstanceStorage: catalogBoolean(row, 'Local instance storage'),
      storageDiskCount: catalogNumber(row, 'Storage disk count'),
      ebsEncryptionSupport: catalogText(row, 'EBS encryption support'),
      ebsOptimizationSupport: catalogText(row, 'EBS optimization support'),
      enaSupport: catalogText(row, 'ENA support'),
      maximumNetworkInterfaces: catalogNumber(row, 'Maximum number of network interfaces'),
      ipv4AddressesPerInterface: catalogNumber(row, 'IPv4 addresses per interface'),
      ipv6AddressesPerInterface: catalogNumber(row, 'IPv6 addresses per interface'),
      ipv6Support: catalogBoolean(row, 'IPv6 support'),
      placementGroupStrategies: catalogText(row, 'Supported placement group strategies'),
      gpus: catalogNumber(row, 'GPUs'),
      fpgas: catalogNumber(row, 'FPGAs'),
      autoRecoverySupport: catalogBoolean(row, 'Auto Recovery support'),
      rebootMigrationSupport: catalogText(row, 'Reboot migration support'),
      rootDeviceTypes: catalogText(row, 'Supported root device types'),
      dedicatedHostSupport: catalogBoolean(row, 'Dedicated Host support'),
      hibernationSupport: catalogBoolean(row, 'On-Demand Hibernation support'),
      burstablePerformanceSupport: catalogBoolean(row, 'Burstable Performance support'),
      ebsBaselineBandwidthMbps: catalogNumber(row, 'EBS Baseline Bandwidth (Mbps)'),
      ebsBaselineIops: catalogNumber(row, 'EBS Baseline IOPS'),
      ebsBaselineThroughputMBps: catalogNumber(row, 'EBS Baseline Throughput (MB/s)'),
      ebsMaximumBandwidthMbps: catalogNumber(row, 'EBS Maximum Bandwidth (Mbps)'),
      ebsMaximumIops: catalogNumber(row, 'EBS Maximum IOPS'),
      ebsMaximumThroughputMBps: catalogNumber(row, 'EBS Maximum Throughput (MB/s)'),
      ebsMaximumAttachments: catalogNumber(row, 'EBS Maximum Attachments'),
      enaExpressSupport: catalogBoolean(row, 'ENA Express support'),
      enaQueuesSupport: catalogBoolean(row, 'ENA queues support'),
    },
    launchSupport: toLaunchSupport(info),
  };
}

function joinOrNull(values: readonly (string | number)[] | undefined, separator: string) {
  return values && values.length > 0 ? values.join(separator) : null;
}

function sumCounts(items: readonly { Count?: number }[] | undefined): number {
  return (items ?? []).reduce((total, item) => total + (item.Count ?? 0), 0);
}

export function fromEmulatorInfo(
  instanceType: string,
  info: InstanceTypeInfo | undefined,
  availabilityZones: string[],
): InstanceTypeSummary {
  const { family, size } = splitInstanceType(instanceType);
  const ebs = info?.EbsInfo;
  const ebsOptimized = ebs?.EbsOptimizedInfo;
  const network = info?.NetworkInfo;
  const storage = info?.InstanceStorageInfo;
  const memoryMiB = info?.MemoryInfo?.SizeInMiB;
  return {
    instanceType,
    family,
    size,
    source: 'emulator',
    freeTierEligible: info?.FreeTierEligible ?? false,
    currentGeneration: info?.CurrentGeneration ?? false,
    vcpus: info?.VCpuInfo?.DefaultVCpus ?? null,
    architecture: joinOrNull(info?.ProcessorInfo?.SupportedArchitectures, ', '),
    memoryGiB: memoryMiB === undefined ? null : memoryMiB / MIB_PER_GIB,
    storageGb: storage?.TotalSizeInGB ?? 0,
    storageType: storage?.Disks?.[0]?.Type ?? null,
    networkPerformance: network?.NetworkPerformance ?? null,
    onDemandPricing: { linux: null, windows: null, suse: null, rhel: null, ubuntuPro: null },
    availabilityZones,
    details: {
      bareMetal: info?.BareMetal ?? null,
      hypervisor: info?.Hypervisor ?? null,
      cores: info?.VCpuInfo?.DefaultCores ?? null,
      validCores: joinOrNull(info?.VCpuInfo?.ValidCores, ','),
      threadsPerCore: info?.VCpuInfo?.DefaultThreadsPerCore ?? null,
      validThreadsPerCore: joinOrNull(info?.VCpuInfo?.ValidThreadsPerCore, ','),
      sustainedClockSpeedGhz: info?.ProcessorInfo?.SustainedClockSpeedInGhz ?? null,
      localInstanceStorage: info?.InstanceStorageSupported ?? null,
      storageDiskCount: sumCounts(storage?.Disks),
      ebsEncryptionSupport: ebs?.EncryptionSupport ?? null,
      ebsOptimizationSupport: ebs?.EbsOptimizedSupport ?? null,
      enaSupport: network?.EnaSupport ?? null,
      maximumNetworkInterfaces: network?.MaximumNetworkInterfaces ?? null,
      ipv4AddressesPerInterface: network?.Ipv4AddressesPerInterface ?? null,
      ipv6AddressesPerInterface: network?.Ipv6AddressesPerInterface ?? null,
      ipv6Support: network?.Ipv6Supported ?? null,
      placementGroupStrategies: joinOrNull(info?.PlacementGroupInfo?.SupportedStrategies, ', '),
      gpus: sumCounts(info?.GpuInfo?.Gpus),
      fpgas: sumCounts(info?.FpgaInfo?.Fpgas),
      autoRecoverySupport: info?.AutoRecoverySupported ?? null,
      rebootMigrationSupport: info?.RebootMigrationSupport ?? null,
      rootDeviceTypes: joinOrNull(info?.SupportedRootDeviceTypes, ', '),
      dedicatedHostSupport: info?.DedicatedHostsSupported ?? null,
      hibernationSupport: info?.HibernationSupported ?? null,
      burstablePerformanceSupport: info?.BurstablePerformanceSupported ?? null,
      ebsBaselineBandwidthMbps: ebsOptimized?.BaselineBandwidthInMbps ?? null,
      ebsBaselineIops: ebsOptimized?.BaselineIops ?? null,
      ebsBaselineThroughputMBps: ebsOptimized?.BaselineThroughputInMBps ?? null,
      ebsMaximumBandwidthMbps: ebsOptimized?.MaximumBandwidthInMbps ?? null,
      ebsMaximumIops: ebsOptimized?.MaximumIops ?? null,
      ebsMaximumThroughputMBps: ebsOptimized?.MaximumThroughputInMBps ?? null,
      ebsMaximumAttachments: ebs?.MaximumEbsAttachments ?? null,
      enaExpressSupport: network?.EnaSrdSupported ?? null,
      enaQueuesSupport:
        network?.FlexibleEnaQueuesSupport === undefined
          ? null
          : network.FlexibleEnaQueuesSupport === 'supported',
    },
    launchSupport: toLaunchSupport(info),
  };
}

function compareInstanceTypes(first: InstanceTypeSummary, second: InstanceTypeSummary): number {
  // Numeric collation puts t3.2xlarge after t3.xlarge and m5.12xlarge after m5.4xlarge
  return first.instanceType.localeCompare(second.instanceType, 'en', { numeric: true });
}

async function listOfferings(
  client: EC2Client,
  locationType: LocationType,
): Promise<Array<{ instanceType: string; location: string }>> {
  const offerings: Array<{ instanceType: string; location: string }> = [];
  const pages = paginateDescribeInstanceTypeOfferings({ client }, { LocationType: locationType });
  for await (const page of pages) {
    for (const offering of page.InstanceTypeOfferings ?? []) {
      if (offering.InstanceType) {
        offerings.push({ instanceType: offering.InstanceType, location: offering.Location ?? '' });
      }
    }
  }
  return offerings;
}

async function describeInstanceTypes(client: EC2Client): Promise<Map<string, InstanceTypeInfo>> {
  const described = new Map<string, InstanceTypeInfo>();
  for await (const page of paginateDescribeInstanceTypes({ client }, {})) {
    for (const info of page.InstanceTypes ?? []) {
      if (info.InstanceType) described.set(info.InstanceType, info);
    }
  }
  return described;
}

async function buildInstanceTypeList(client: EC2Client): Promise<InstanceTypeList> {
  const [regionOfferings, zoneOfferings, described] = await Promise.all([
    listOfferings(client, 'region'),
    listOfferings(client, 'availability-zone'),
    describeInstanceTypes(client),
  ]);
  const offeredTypes = [...new Set(regionOfferings.map((offering) => offering.instanceType))];
  const zonesByType = new Map<string, string[]>();
  for (const { instanceType, location } of zoneOfferings) {
    zonesByType.set(instanceType, [...(zonesByType.get(instanceType) ?? []), location]);
  }

  const instanceTypes = offeredTypes
    .map((instanceType) => {
      const zones = (zonesByType.get(instanceType) ?? []).sort();
      const row = instanceTypeCatalog.get(instanceType);
      return row
        ? fromCatalogRow(instanceType, row, described.get(instanceType), zones)
        : fromEmulatorInfo(instanceType, described.get(instanceType), zones);
    })
    .sort(compareInstanceTypes);

  const offered = new Set(offeredTypes);
  const fromCatalog = instanceTypes.filter((type) => type.source === 'catalog').length;
  return {
    instanceTypes,
    counts: {
      offered: offeredTypes.length,
      fromCatalog,
      fromEmulator: offeredTypes.length - fromCatalog,
      catalogOnlySkipped: [...instanceTypeCatalog.keys()].filter((type) => !offered.has(type))
        .length,
    },
  };
}

interface CachedList {
  /** The client of the emulator session the list was built from. */
  client: EC2Client;
  list: Promise<InstanceTypeList>;
}

export function createInstanceTypesService(getClient: () => EC2Client) {
  let cached: CachedList | undefined;

  /**
   * The merged list, built once per emulator session: the client factory hands out a new client
   * after an emulator restart, which is when the offerings can change.
   */
  function listInstanceTypes(): Promise<InstanceTypeList> {
    const client = getClient();
    if (cached?.client === client) return cached.list;

    const list = buildInstanceTypeList(client);
    const entry: CachedList = { client, list };
    cached = entry;
    // A failed build must not be served from the cache to later requests
    list.catch(() => {
      if (cached === entry) cached = undefined;
    });
    return list;
  }

  /** The names of the current generation types with these attributes. */
  async function findInstanceTypes(search: InstanceTypeSearch): Promise<string[]> {
    const { architecture, cpuManufacturer, vcpus, memoryGiB, storageGb, networkGbps } = search;
    const pages = paginateGetInstanceTypesFromInstanceRequirements(
      { client: getClient() },
      {
        ArchitectureTypes: architecture ? [architecture] : ALL_ARCHITECTURES,
        VirtualizationTypes: ['hvm'],
        InstanceRequirements: {
          // The operation asks for both minimums
          VCpuCount: { Min: vcpus?.min ?? 0, Max: vcpus?.max },
          MemoryMiB: { Min: toMiB(memoryGiB?.min) ?? 0, Max: toMiB(memoryGiB?.max) },
          CpuManufacturers: cpuManufacturer && [cpuManufacturer],
          TotalLocalStorageGB: toSdkRange(storageGb),
          NetworkBandwidthGbps: toSdkRange(networkGbps),
          InstanceGenerations: ['current'],
          // Both are left out unless they are asked for, and t3.micro is burstable
          BareMetal: 'included',
          BurstablePerformance: 'included',
        },
      },
    );
    const found: string[] = [];
    for await (const page of pages) {
      for (const { InstanceType: name } of page.InstanceTypes ?? []) if (name) found.push(name);
    }
    return found;
  }

  return { listInstanceTypes, findInstanceTypes };
}

export type InstanceTypesService = ReturnType<typeof createInstanceTypesService>;
