import { isDeepStrictEqual } from 'node:util';
import {
  DescribeLaunchTemplateVersionsCommand,
  type EC2Client,
  type LaunchTemplateBlockDeviceMappingRequest,
  type LaunchTemplateInstanceNetworkInterfaceSpecificationRequest,
  type RequestLaunchTemplateData,
  type ResponseLaunchTemplateData,
  type RunInstancesRequest,
} from '@aws-sdk/client-ec2';
import { z } from 'zod';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { ec2Error } from '../security-groups/network-security-helpers.js';
import { readInstanceData, readInstanceLaunchData } from './instance-template-data.js';
import {
  type LaunchSettingsInput,
  toLaunchTemplateData,
  toRequestLaunchTemplateData,
  toRunInstancesFields,
} from './launch-settings.js';
import { SUBNET_ADDRESS_FIELDS } from './other-settings.js';

const HTTP_BAD_REQUEST = 400;
const HOST_TENANCY = 'host';
const NAMED_GROUPS_MESSAGE =
  'The source names its security groups instead of giving their IDs, and EC2 does not take such ' +
  'groups together with a subnet or a network interface. Select the security groups first.';
const LISTED_ADDRESSES_MESSAGE =
  'The source lists the private IP addresses of this network interface one by one, which this ' +
  'form does not show. Leave the addresses as they are, or remove the network interface and add ' +
  'a new one.';

/**
 * What the form showed after it loaded its source. It is only compared with what the form sends,
 * so it may hold values that the form itself would refuse.
 */
const loadedSettingsSchema = z
  .looseObject({
    securityGroupIds: z.array(z.string()).optional(),
    rootVolume: z.looseObject({}).optional(),
    additionalVolumes: z.array(z.looseObject({})).optional(),
    primaryInterface: z.looseObject({}).optional(),
    additionalInterfaces: z.array(z.looseObject({})).optional(),
    tagSpecifications: z.array(z.looseObject({ tags: z.array(z.looseObject({})) })).optional(),
  })
  .transform((settings) => settings as unknown as LaunchSettingsInput);

export const templateSourceSchema = z.strictObject({
  launchTemplateId: z
    .string()
    .regex(/^lt-[0-9a-f]+$/, 'Expected a launch template ID such as lt-0abc'),
  version: z.string().regex(/^(\d+|\$Latest|\$Default)$/, 'Expected a version number'),
  settings: loadedSettingsSchema,
});
export const instanceSourceSchema = z.strictObject({
  instanceId: z.string().regex(/^i-[0-9a-f]+$/, 'Expected an instance ID such as i-0abc'),
  settings: loadedSettingsSchema,
  /** The settings of the instance as the page loaded them, as the API answered them. */
  loaded: z.looseObject({}),
});
export const settingsSourceSchema = z.union([templateSourceSchema, instanceSourceSchema]);

export type TemplateSource = z.infer<typeof templateSourceSchema>;
type InstanceSource = z.infer<typeof instanceSourceSchema>;
export type SettingsSource = z.infer<typeof settingsSourceSchema>;

type Fields = Record<string, unknown>;

function isFields(value: unknown): value is Fields {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Date) &&
    !(value instanceof Uint8Array)
  );
}

/**
 * The stored fields with what the user changed in the form: a field the form shows and the user
 * left alone keeps its stored value, and so does a field the form cannot show.
 */
export function mergeFields(stored: Fields, shown: Fields, wanted: Fields): Fields {
  const merged: Fields = { ...stored };
  for (const name of new Set([...Object.keys(shown), ...Object.keys(wanted)])) {
    const [before, after] = [shown[name], wanted[name]];
    if (isDeepStrictEqual(before, after)) continue;
    if ([before, after].some(isFields)) {
      const [storedField, beforeField, afterField] = [stored[name], before, after].map((value) =>
        isFields(value) ? value : {},
      ) as [Fields, Fields, Fields];
      merged[name] = mergeFields(storedField, beforeField, afterField);
      if (Object.keys(merged[name] as Fields).length === 0) delete merged[name];
    } else if (after === undefined) {
      delete merged[name];
    } else {
      merged[name] = after;
    }
  }
  return merged;
}

/** EC2 reads these together: the type decides which of the others it takes, and their defaults. */
const VOLUME_TYPE_FIELDS = ['VolumeType', 'Iops', 'Throughput'] as const;

/**
 * A stored volume with the user's changes. The form shows EC2's defaults for the type, the IOPS and
 * the throughput that the source leaves out: a change of one sends what is shown for all three.
 */
function mergeVolume(
  stored: LaunchTemplateBlockDeviceMappingRequest,
  shown: LaunchTemplateBlockDeviceMappingRequest,
  wanted: LaunchTemplateBlockDeviceMappingRequest,
): LaunchTemplateBlockDeviceMappingRequest {
  const merged: LaunchTemplateBlockDeviceMappingRequest = mergeFields(
    stored as Fields,
    shown as Fields,
    wanted as Fields,
  );
  if (VOLUME_TYPE_FIELDS.every((name) => shown.Ebs?.[name] === wanted.Ebs?.[name])) return merged;
  const ebs: Fields = { ...merged.Ebs };
  for (const name of VOLUME_TYPE_FIELDS) {
    const value = wanted.Ebs?.[name];
    if (value === undefined) delete ebs[name];
    else ebs[name] = value;
  }
  return { ...merged, Ebs: ebs };
}

/** The entries of one list as the form has them, each with its position in the stored list. */
interface FormList<Item> {
  items: readonly Item[];
  positions: ReadonlyArray<number | undefined>;
}

/** Entries that the form did not show stay; the others follow the form. */
function mergeList<Item extends object>(
  stored: readonly Item[],
  shown: FormList<Item>,
  wanted: FormList<Item>,
  mergeItem: (stored: Item, shown: Item, wanted: Item) => Item,
): Item[] {
  const kept = stored.flatMap((item, position) => {
    const before = shown.items[shown.positions.indexOf(position)];
    if (!before) return [item];
    const after = wanted.items[wanted.positions.indexOf(position)];
    return after ? [mergeItem(item, before, after)] : [];
  });
  const isStored = (position: number | undefined) =>
    position !== undefined && shown.positions.includes(position) && position < stored.length;
  // What the form only proposed, such as the root volume of the AMI, is not a choice of the user
  const proposed = shown.items.filter((_item, index) => !isStored(shown.positions[index]));
  const added = wanted.items.filter(
    (item, index) =>
      !isStored(wanted.positions[index]) &&
      !proposed.some((proposal) => isDeepStrictEqual(proposal, item)),
  );
  return [...kept, ...added];
}

function volumePositions(settings: LaunchSettingsInput): Array<number | undefined> {
  return [
    ...(settings.rootVolume ? [settings.rootVolume.sourceIndex] : []),
    ...(settings.additionalVolumes ?? []).map((volume) => volume.sourceIndex),
  ];
}

function interfacePositions(settings: LaunchSettingsInput): Array<number | undefined> {
  return [
    settings.primaryInterface?.sourceIndex,
    ...(settings.additionalInterfaces ?? []).map((item) => item.sourceIndex),
  ];
}

type InterfaceData = LaunchTemplateInstanceNetworkInterfaceSpecificationRequest;

function mergeInterface(
  stored: InterfaceData,
  shown: InterfaceData,
  wanted: InterfaceData,
): InterfaceData {
  // An existing interface brings its own settings; EC2 refuses to set them next to its ID
  if (wanted.NetworkInterfaceId && wanted.NetworkInterfaceId !== shown.NetworkInterfaceId) {
    return wanted;
  }
  // The listed addresses belong to the subnet they were stored with
  const kept: InterfaceData =
    wanted.SubnetId === shown.SubnetId
      ? stored
      : {
          ...stored,
          ...Object.fromEntries(SUBNET_ADDRESS_FIELDS.map((name) => [name, undefined])),
        };
  const changesAddresses =
    wanted.PrivateIpAddress !== shown.PrivateIpAddress ||
    wanted.SecondaryPrivateIpAddressCount !== shown.SecondaryPrivateIpAddressCount;
  if (kept.PrivateIpAddresses?.length && changesAddresses) {
    throw ec2Error('InvalidParameterCombination', LISTED_ADDRESSES_MESSAGE, HTTP_BAD_REQUEST);
  }
  return mergeFields(kept as Fields, shown as Fields, wanted as Fields) as InterfaceData;
}

/** An added interface takes a free number: the stored ones may not count up without a gap. */
function withFreeDeviceIndexes(items: readonly InterfaceData[]): InterfaceData[] {
  const used = new Set<string>();
  return items.map((item) => {
    const card = item.NetworkCardIndex ?? 0;
    let index = item.DeviceIndex ?? 0;
    while (used.has(`${card}:${index}`)) index += 1;
    used.add(`${card}:${index}`);
    return item.DeviceIndex === index || (index === 0 && item.DeviceIndex === undefined)
      ? item
      : { ...item, DeviceIndex: index };
  });
}

/** Stored fields that would contradict what the user chose, or that belonged to it. */
function withoutLeftovers(
  stored: RequestLaunchTemplateData,
  merged: RequestLaunchTemplateData,
): RequestLaunchTemplateData {
  const result = { ...merged };
  if (result.InstanceType && result.InstanceType !== stored.InstanceType) {
    delete result.InstanceRequirements;
  }
  if (result.Placement) {
    const [before, placement] = [stored.Placement ?? {}, { ...result.Placement }];
    if (placement.GroupName !== before.GroupName) {
      delete placement.GroupId;
      delete placement.PartitionNumber;
    }
    if (placement.AvailabilityZone !== before.AvailabilityZone) delete placement.AvailabilityZoneId;
    if (placement.Tenancy !== before.Tenancy && placement.Tenancy !== HOST_TENANCY) {
      delete placement.Affinity;
      delete placement.HostResourceGroupArn;
    }
    if (placement.HostId && placement.HostId !== before.HostId) {
      delete placement.HostResourceGroupArn;
    }
    if (Object.keys(placement).length > 0) result.Placement = placement;
    else delete result.Placement;
  }
  return result;
}

/** Settings that are one choice: the new one takes the place of the stored one as a whole. */
function replacesWhole(
  name: keyof RequestLaunchTemplateData,
  shown: RequestLaunchTemplateData,
  wanted: RequestLaunchTemplateData,
): boolean {
  if (name === 'IamInstanceProfile' || name === 'CapacityReservationSpecification') return true;
  return (
    name === 'InstanceMarketOptions' &&
    shown.InstanceMarketOptions?.MarketType !== wanted.InstanceMarketOptions?.MarketType
  );
}

function mergeGroupNames(
  stored: RequestLaunchTemplateData,
  shown: RequestLaunchTemplateData,
  wanted: RequestLaunchTemplateData,
  merged: RequestLaunchTemplateData,
): void {
  if (!stored.SecurityGroups?.length) return;
  const groupsOf = (data: RequestLaunchTemplateData) =>
    data.NetworkInterfaces?.[0]?.Groups ?? data.SecurityGroupIds ?? [];
  if (groupsOf(wanted).length > 0 && !isDeepStrictEqual(groupsOf(shown), groupsOf(wanted))) {
    delete merged.SecurityGroups;
  } else if (merged.NetworkInterfaces?.length && !stored.NetworkInterfaces?.length) {
    throw ec2Error('InvalidParameterCombination', NAMED_GROUPS_MESSAGE, HTTP_BAD_REQUEST);
  }
}

type ToData = (settings: LaunchSettingsInput) => RequestLaunchTemplateData;

/**
 * The data of the source with what the user changed in the form. EC2 replaces a setting as a
 * whole, so everything the form has no field for would be lost if only its fields were sent.
 */
export function mergeSettings(
  stored: RequestLaunchTemplateData,
  loaded: LaunchSettingsInput,
  settings: LaunchSettingsInput,
  toData: ToData = toRequestLaunchTemplateData,
): RequestLaunchTemplateData {
  const [shown, wanted] = [toData(loaded), toData(settings)];
  const {
    BlockDeviceMappings: shownVolumes = [],
    NetworkInterfaces: shownInterfaces = [],
    TagSpecifications: shownTags = [],
    ...shownFields
  } = shown;
  const {
    BlockDeviceMappings: wantedVolumes = [],
    NetworkInterfaces: wantedInterfaces = [],
    TagSpecifications: wantedTags = [],
    ...wantedFields
  } = wanted;

  const merged = mergeFields(
    stored as Fields,
    shownFields as Fields,
    wantedFields as Fields,
  ) as RequestLaunchTemplateData;
  for (const name of Object.keys({ ...shownFields, ...wantedFields }) as Array<
    keyof typeof wantedFields
  >) {
    if (!replacesWhole(name, shown, wanted)) continue;
    if (isDeepStrictEqual(shown[name], wanted[name])) continue;
    if (wanted[name] === undefined) delete merged[name];
    else Object.assign(merged, { [name]: wanted[name] });
  }

  const volumes = mergeList<LaunchTemplateBlockDeviceMappingRequest>(
    stored.BlockDeviceMappings ?? [],
    { items: shownVolumes, positions: volumePositions(loaded) },
    { items: wantedVolumes, positions: volumePositions(settings) },
    (item, before, after) => {
      const volume = mergeVolume(item, before, after);
      const isRoot = after === wantedVolumes[0] && settings.rootVolume !== undefined;
      // The snapshot of a root volume belongs to its AMI
      return isRoot && settings.imageId !== loaded.imageId
        ? { ...volume, Ebs: { ...volume.Ebs, SnapshotId: undefined } }
        : volume;
    },
  );
  // A volume of the form takes the place of a mapping that keeps its device empty
  const mappings = volumes.filter(
    (item) =>
      item.Ebs !== undefined ||
      !volumes.some((other) => other !== item && other.DeviceName === item.DeviceName),
  );
  const interfaces = withFreeDeviceIndexes(
    mergeList(
      stored.NetworkInterfaces ?? [],
      { items: shownInterfaces, positions: interfacePositions(loaded) },
      { items: wantedInterfaces, positions: interfacePositions(settings) },
      mergeInterface,
    ),
  );
  const typesOf = (tags: NonNullable<RequestLaunchTemplateData['TagSpecifications']>) =>
    tags.map((specification) => specification.ResourceType);
  const storedTypes = typesOf(stored.TagSpecifications ?? []);
  const positionsOf = (tags: NonNullable<RequestLaunchTemplateData['TagSpecifications']>) =>
    typesOf(tags).map((type) => {
      const position = storedTypes.indexOf(type);
      return position < 0 ? undefined : position;
    });
  const tagSpecifications = mergeList(
    stored.TagSpecifications ?? [],
    { items: shownTags, positions: positionsOf(shownTags) },
    { items: wantedTags, positions: positionsOf(wantedTags) },
    (item, before, after) => (isDeepStrictEqual(before, after) ? item : after),
  );

  const lists = {
    BlockDeviceMappings: mappings,
    NetworkInterfaces: interfaces,
    TagSpecifications: tagSpecifications,
  };
  for (const [name, items] of Object.entries(lists)) {
    if (items.length > 0) Object.assign(merged, { [name]: items });
    else delete merged[name as keyof typeof lists];
  }
  mergeGroupNames(stored, shown, wanted, merged);
  return withoutLeftovers(stored, merged);
}

/** The page shows what it loaded, but the copy would take the settings of the instance now. */
function assertUnchanged(
  { instanceId, loaded }: InstanceSource,
  stored: RequestLaunchTemplateData,
): void {
  const current = toLaunchTemplateData(stored as ResponseLaunchTemplateData);
  if (!isDeepStrictEqual(asJson(current), asJson(loaded))) {
    throw changedSinceOpenedError(`The instance ${instanceId}`);
  }
}

function asJson(value: object): unknown {
  return JSON.parse(JSON.stringify(value));
}

async function readTemplateData(
  client: EC2Client,
  { launchTemplateId, version }: TemplateSource,
): Promise<RequestLaunchTemplateData> {
  const response = await client.send(
    new DescribeLaunchTemplateVersionsCommand({
      LaunchTemplateId: launchTemplateId,
      Versions: [version],
    }),
  );
  const found = response.LaunchTemplateVersions?.[0];
  if (!found) {
    throw ec2Error(
      'InvalidLaunchTemplateId.VersionNotFound',
      `Version ${version} of the launch template ${launchTemplateId} does not exist.`,
      HTTP_BAD_REQUEST,
    );
  }
  return (found.LaunchTemplateData ?? {}) as RequestLaunchTemplateData;
}

/** The complete data of a new template or version, which starts from another one or an instance. */
export async function toTemplateDataFrom(
  client: EC2Client,
  source: SettingsSource | undefined,
  settings: LaunchSettingsInput,
): Promise<RequestLaunchTemplateData> {
  if (!source) return toRequestLaunchTemplateData(settings);
  if (!('instanceId' in source)) {
    return mergeSettings(await readTemplateData(client, source), source.settings, settings);
  }
  const stored = await readInstanceData(client, source.instanceId);
  assertUnchanged(source, stored);
  return mergeSettings(stored, source.settings, settings);
}

/** RunInstances overrides its template member by member, so only changed members are sent. */
function changedMembers(
  stored: RequestLaunchTemplateData,
  merged: RequestLaunchTemplateData,
): RequestLaunchTemplateData {
  return Object.fromEntries(
    Object.entries(merged).filter(
      ([name, value]) => !isDeepStrictEqual(value, stored[name as keyof RequestLaunchTemplateData]),
    ),
  );
}

/**
 * The volumes of a launch from a template. Leaving one out does not remove it: without any other
 * volume, EC2 takes the template's list. "NoDevice" says that the device stays empty.
 */
function withRemovedVolumes(
  stored: RequestLaunchTemplateData,
  merged: RequestLaunchTemplateData,
): RequestLaunchTemplateData {
  const kept = merged.BlockDeviceMappings ?? [];
  const removed = (stored.BlockDeviceMappings ?? []).filter(
    ({ DeviceName }) => !kept.some((mapping) => mapping.DeviceName === DeviceName),
  );
  if (removed.length === 0) return merged;
  return {
    ...merged,
    BlockDeviceMappings: [
      ...kept,
      ...removed.map(({ DeviceName }) => ({ DeviceName, NoDevice: '' })),
    ],
  };
}

/** The RunInstances fields of a launch, with everything its source has and the form lacks. */
export async function toLaunchFieldsFrom(
  client: EC2Client,
  source: SettingsSource | undefined,
  settings: LaunchSettingsInput,
): Promise<Partial<RunInstancesRequest>> {
  if (!source) return toRunInstancesFields(settings);
  const toData: ToData = (value) => toRunInstancesFields(value) as RequestLaunchTemplateData;
  if ('instanceId' in source) {
    const stored = await readInstanceLaunchData(client, source.instanceId);
    assertUnchanged(source, stored);
    const { RamDiskId, ...fields } = mergeSettings(stored, source.settings, settings, toData);
    return { ...(fields as Partial<RunInstancesRequest>), RamdiskId: RamDiskId };
  }
  const stored = await readTemplateData(client, source);
  // The interfaces of the template can only be replaced, not taken away
  const wanted =
    stored.NetworkInterfaces?.length && source.settings.primaryInterface
      ? { ...settings, primaryInterface: settings.primaryInterface ?? {} }
      : settings;
  const merged = mergeSettings(stored, source.settings, wanted, toData);
  return changedMembers(stored, withRemovedVolumes(stored, merged)) as Partial<RunInstancesRequest>;
}
