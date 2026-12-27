// Shared DTOs, matching apps/api/src/services/lightsail (catalog, mappers, instances, disks).
// Each area keeps its own types in <area>/<area>-types.ts.
import type { LightsailAddOn } from './auto-snapshots/auto-snapshots-types';

/** Where a resource lives; Region-wide resources (buckets, key pairs) have the zone "all". */
export interface LightsailLocation {
  regionName: string;
  availabilityZone: string;
}

/** A Lightsail tag; key-only tags have a null value. */
export interface LightsailTag {
  key: string;
  value: string | null;
}

/** A tag as the API accepts it; an empty or missing value makes a key-only tag. */
export interface LightsailTagInput {
  key: string;
  value?: string;
}

export interface RegionInfo {
  name: string;
  /** The console's short name, for example "Virginia". */
  displayName: string;
  description: string | null;
  availabilityZones: string[];
}

export interface BlueprintSummary {
  blueprintId: string;
  name: string;
  group: string | null;
  /** "os" for an operating system only, "app" for a pre-configured application. */
  type: string | null;
  description: string | null;
  version: string | null;
  /** LINUX_UNIX or WINDOWS. */
  platform: string | null;
  /** The lowest bundle power the blueprint runs on (0 = any bundle). */
  minPower: number;
  /** Whether it runs without a public IPv4 address. */
  supportsIpv6Only: boolean;
  isActive: boolean;
  productUrl: string | null;
  licenseUrl: string | null;
}

export interface InstanceBundle {
  bundleId: string;
  name: string;
  price: number;
  cpuCount: number;
  ramSizeInGb: number;
  diskSizeInGb: number;
  transferPerMonthInGb: number;
  power: number;
  supportedPlatforms: string[];
  isActive: boolean;
  publicIpv4AddressCount: number | null;
}

export interface DatabaseBlueprint {
  blueprintId: string;
  engine: string;
  engineVersion: string;
  engineDescription: string | null;
  engineVersionDescription: string | null;
  isEngineDefault: boolean;
}

export interface DatabaseBundle {
  bundleId: string;
  name: string;
  price: number;
  cpuCount: number;
  ramSizeInGb: number;
  diskSizeInGb: number;
  transferPerMonthInGb: number;
  isEncrypted: boolean;
  isActive: boolean;
  isHighAvailability: boolean;
}

export interface BucketBundle {
  bundleId: string;
  name: string;
  price: number;
  storagePerMonthInGb: number;
  transferPerMonthInGb: number;
  isActive: boolean;
}

export interface ContainerPower {
  powerId: string;
  name: string;
  price: number;
  cpuCount: number;
  ramSizeInGb: number;
  isActive: boolean;
}

export interface DistributionPlan {
  bundleId: string;
  name: string;
  price: number;
  transferPerMonthInGb: number;
  isActive: boolean;
}

/** An instance as the list, the cards and the instance pickers show it. */
export interface InstanceSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  location: LightsailLocation;
  blueprintId: string | null;
  blueprintName: string | null;
  bundleId: string | null;
  /** pending, running, stopping, stopped, shutting-down, terminated. */
  state: string;
  /** dualstack, ipv4 or ipv6. */
  ipAddressType: string | null;
  publicIpAddress: string | null;
  privateIpAddress: string | null;
  ipv6Addresses: string[];
  isStaticIp: boolean;
  cpuCount: number | null;
  ramSizeInGb: number | null;
  diskSizeInGb: number | null;
  username: string | null;
  sshKeyName: string | null;
  tags: LightsailTag[];
}

export interface DomainValidationRecord {
  domainName: string | null;
  recordName: string | null;
  recordType: string | null;
  recordValue: string | null;
  validationStatus: string | null;
}

/** A Lightsail certificate, used by distributions and container services. */
export interface CertificateSummary {
  name: string;
  arn: string | null;
  domainName: string | null;
  subjectAlternativeNames: string[];
  /** PENDING_VALIDATION, ISSUED, INACTIVE, EXPIRED, VALIDATION_TIMED_OUT, REVOKED, FAILED. */
  status: string;
  inUseResourceCount: number;
  createdAt: string | null;
  issuedAt: string | null;
  notAfter: string | null;
  domainValidationRecords: DomainValidationRecord[];
  tags: LightsailTag[];
}

/** An additional block storage disk. */
export interface DiskSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  location: LightsailLocation;
  sizeInGb: number;
  iops: number | null;
  /** pending, available, in-use, error. */
  state: string;
  isAttached: boolean;
  attachedTo: string | null;
  path: string | null;
  addOns: LightsailAddOn[];
  tags: LightsailTag[];
}
