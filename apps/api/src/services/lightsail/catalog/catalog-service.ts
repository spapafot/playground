import {
  GetBlueprintsCommand,
  GetBucketBundlesCommand,
  GetBundlesCommand,
  GetContainerServicePowersCommand,
  GetDistributionBundlesCommand,
  GetRegionsCommand,
  GetRelationalDatabaseBlueprintsCommand,
  GetRelationalDatabaseBundlesCommand,
  type Blueprint,
  type Bundle,
  type ContainerServicePower,
  type DistributionBundle,
  type Region,
  type RelationalDatabaseBlueprint,
  type RelationalDatabaseBundle,
  type BucketBundle as SdkBucketBundle,
} from '@aws-sdk/client-lightsail';
import type { LightsailContext } from '../lightsail-context.js';
import { collectPages } from '../lightsail-pages.js';

export interface RegionInfo {
  name: string;
  /** The console's short name, for example "Virginia". */
  displayName: string;
  description: string | null;
  /** Zones that are available, in order (us-east-1a ...). */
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
  /** Compared with a blueprint's minPower to tell which sizes it runs on. */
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
  /** High Availability bundles add a standby in a second zone; their ids hold "_ha_". */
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

const HIGH_AVAILABILITY_BUNDLE = /_ha_/;

export function toRegionInfo(region: Region): RegionInfo {
  return {
    name: region.name ?? '',
    displayName: region.displayName ?? region.name ?? '',
    description: region.description ?? null,
    availabilityZones: (region.availabilityZones ?? [])
      .filter((zone) => zone.zoneName && (zone.state ?? 'available') === 'available')
      .map((zone) => zone.zoneName as string),
  };
}

/**
 * The applications that AWS lists as compatible with IPv6-only plans, by blueprint group. Every
 * operating system and Windows blueprint is compatible. GetBlueprints doesn't tell.
 */
const IPV6_ONLY_APP_GROUPS: ReadonlySet<string> = new Set(['lamp-bitnami', 'mean', 'redmine']);

function supportsIpv6Only({ type, platform, group }: Blueprint): boolean {
  return type !== 'app' || platform === 'WINDOWS' || IPV6_ONLY_APP_GROUPS.has(group ?? '');
}

export function toBlueprintSummary(blueprint: Blueprint): BlueprintSummary {
  return {
    blueprintId: blueprint.blueprintId ?? '',
    name: blueprint.name ?? blueprint.blueprintId ?? '',
    group: blueprint.group ?? null,
    type: blueprint.type ?? null,
    description: blueprint.description ?? null,
    version: blueprint.version ?? null,
    platform: blueprint.platform ?? null,
    minPower: blueprint.minPower ?? 0,
    supportsIpv6Only: supportsIpv6Only(blueprint),
    isActive: blueprint.isActive ?? true,
    productUrl: blueprint.productUrl ?? null,
    licenseUrl: blueprint.licenseUrl ?? null,
  };
}

export function toInstanceBundle(bundle: Bundle): InstanceBundle {
  return {
    bundleId: bundle.bundleId ?? '',
    name: bundle.name ?? bundle.bundleId ?? '',
    price: bundle.price ?? 0,
    cpuCount: bundle.cpuCount ?? 0,
    ramSizeInGb: bundle.ramSizeInGb ?? 0,
    diskSizeInGb: bundle.diskSizeInGb ?? 0,
    transferPerMonthInGb: bundle.transferPerMonthInGb ?? 0,
    power: bundle.power ?? 0,
    supportedPlatforms: bundle.supportedPlatforms ?? [],
    isActive: bundle.isActive ?? true,
    publicIpv4AddressCount: bundle.publicIpv4AddressCount ?? null,
  };
}

export function toDatabaseBlueprint(blueprint: RelationalDatabaseBlueprint): DatabaseBlueprint {
  return {
    blueprintId: blueprint.blueprintId ?? '',
    engine: blueprint.engine ?? '',
    engineVersion: blueprint.engineVersion ?? '',
    engineDescription: blueprint.engineDescription ?? null,
    engineVersionDescription: blueprint.engineVersionDescription ?? null,
    isEngineDefault: blueprint.isEngineDefault ?? false,
  };
}

export function toDatabaseBundle(bundle: RelationalDatabaseBundle): DatabaseBundle {
  const bundleId = bundle.bundleId ?? '';
  return {
    bundleId,
    name: bundle.name ?? bundleId,
    price: bundle.price ?? 0,
    cpuCount: bundle.cpuCount ?? 0,
    ramSizeInGb: bundle.ramSizeInGb ?? 0,
    diskSizeInGb: bundle.diskSizeInGb ?? 0,
    transferPerMonthInGb: bundle.transferPerMonthInGb ?? 0,
    isEncrypted: bundle.isEncrypted ?? false,
    isActive: bundle.isActive ?? true,
    isHighAvailability: HIGH_AVAILABILITY_BUNDLE.test(bundleId),
  };
}

export function toBucketBundle(bundle: SdkBucketBundle): BucketBundle {
  return {
    bundleId: bundle.bundleId ?? '',
    name: bundle.name ?? bundle.bundleId ?? '',
    price: bundle.price ?? 0,
    storagePerMonthInGb: bundle.storagePerMonthInGb ?? 0,
    transferPerMonthInGb: bundle.transferPerMonthInGb ?? 0,
    isActive: bundle.isActive ?? true,
  };
}

export function toContainerPower(power: ContainerServicePower): ContainerPower {
  return {
    powerId: power.powerId ?? '',
    name: power.name ?? power.powerId ?? '',
    price: power.price ?? 0,
    cpuCount: power.cpuCount ?? 0,
    ramSizeInGb: power.ramSizeInGb ?? 0,
    isActive: power.isActive ?? true,
  };
}

export function toDistributionPlan(bundle: DistributionBundle): DistributionPlan {
  return {
    bundleId: bundle.bundleId ?? '',
    name: bundle.name ?? bundle.bundleId ?? '',
    price: bundle.price ?? 0,
    transferPerMonthInGb: bundle.transferPerMonthInGb ?? 0,
    isActive: bundle.isActive ?? true,
  };
}

/** The configured Region with its zones; the emulator lists 19 Regions but serves one. */
export async function getRegion(context: LightsailContext): Promise<RegionInfo> {
  const output = await context
    .lightsail()
    .send(new GetRegionsCommand({ includeAvailabilityZones: true }));
  const region = (output.regions ?? []).find((candidate) => candidate.name === context.region);
  return region
    ? toRegionInfo(region)
    : {
        name: context.region,
        displayName: context.region,
        description: null,
        availabilityZones: [],
      };
}

export async function listBlueprints(context: LightsailContext): Promise<BlueprintSummary[]> {
  const blueprints = await collectPages(async (pageToken) => {
    const output = await context.lightsail().send(new GetBlueprintsCommand({ pageToken }));
    return { items: output.blueprints, nextPageToken: output.nextPageToken };
  });
  return blueprints.map(toBlueprintSummary).filter((blueprint) => blueprint.isActive);
}

export async function listBundles(context: LightsailContext): Promise<InstanceBundle[]> {
  const bundles = await collectPages(async (pageToken) => {
    const output = await context.lightsail().send(new GetBundlesCommand({ pageToken }));
    return { items: output.bundles, nextPageToken: output.nextPageToken };
  });
  return bundles.map(toInstanceBundle).filter((bundle) => bundle.isActive);
}

export async function listDatabaseBlueprints(
  context: LightsailContext,
): Promise<DatabaseBlueprint[]> {
  const blueprints = await collectPages(async (pageToken) => {
    const output = await context
      .lightsail()
      .send(new GetRelationalDatabaseBlueprintsCommand({ pageToken }));
    return { items: output.blueprints, nextPageToken: output.nextPageToken };
  });
  return blueprints.map(toDatabaseBlueprint);
}

export async function listDatabaseBundles(context: LightsailContext): Promise<DatabaseBundle[]> {
  const bundles = await collectPages(async (pageToken) => {
    const output = await context
      .lightsail()
      .send(new GetRelationalDatabaseBundlesCommand({ pageToken }));
    return { items: output.bundles, nextPageToken: output.nextPageToken };
  });
  return bundles.map(toDatabaseBundle).filter((bundle) => bundle.isActive);
}

export async function listBucketBundles(context: LightsailContext): Promise<BucketBundle[]> {
  const output = await context.lightsail().send(new GetBucketBundlesCommand({}));
  return (output.bundles ?? []).map(toBucketBundle).filter((bundle) => bundle.isActive);
}

export async function listContainerPowers(context: LightsailContext): Promise<ContainerPower[]> {
  const output = await context.lightsail().send(new GetContainerServicePowersCommand({}));
  return (output.powers ?? []).map(toContainerPower).filter((power) => power.isActive);
}

export async function listDistributionPlans(
  context: LightsailContext,
): Promise<DistributionPlan[]> {
  const output = await context.lightsail().send(new GetDistributionBundlesCommand({}));
  return (output.bundles ?? []).map(toDistributionPlan).filter((bundle) => bundle.isActive);
}
