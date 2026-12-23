import type { CapacityReservationSummary } from '../capacity-reservations/capacity-reservation-types';
import { HOST_TENANCY } from '../dedicated-hosts/dedicated-host-rules';
import type { DedicatedHost } from '../dedicated-hosts/dedicated-host-types';
import type { ImageSummary } from '../images/images-types';
import type { InstanceDetail } from '../instances/instances-types';
import type {
  LaunchSettingsInput,
  LaunchTagResourceType,
  LaunchTemplateData,
  Switch,
  WizardSecurityGroupInput,
} from '../launch-templates/launch-templates-types';
import type { Ec2Tag } from '../shared/ec2-shared-types';
import type { VolumeSettingsErrors } from '../volumes/volume-type-limits';
import {
  EMPTY_ADVANCED_DRAFT,
  advancedDraftFrom,
  advancedSettingsOf,
  switchOf,
  reservationNeedsOf,
  validateReservation,
  validateSpotDraft,
  type AdvancedDraft,
  type SpotDraftErrors,
} from './launch-advanced';
import { validateHost } from './launch-host';
import {
  interfaceLimitOf,
  interfacesFromTemplate,
  toInterfaceInputs,
  validateInterfaces,
  type InterfaceContext,
  type NetworkInterfaceDraft,
  type NetworkInterfaceErrors,
} from './launch-interfaces';
import {
  defaultRootVolume,
  hasEbsRoot,
  imageDataVolumes,
  minRootSizeOf,
  toDataVolumeInputs,
  toRootVolumeInput,
  validateDataVolumes,
  validateRootVolume,
  volumesFromTemplate,
  type DataVolumeDraft,
  type DataVolumeErrors,
  type RootVolumeDraft,
} from './launch-volumes';

/** The same sections build "Launch an instance" and the launch template forms. */
export type LaunchFormMode = 'launch' | 'template';

export const DEFAULT_INSTANCE_TYPE = 't3.micro';
/** The emulator's account attribute max-instances. */
export const MAX_INSTANCE_COUNT = 20;
export const ANYWHERE_CIDR = '0.0.0.0/0';
export const NAME_TAG_KEY = 'Name';
export const LAUNCH_WIZARD_PREFIX = 'launch-wizard-';
const DEFAULT_HOP_LIMIT = '2';
const MIN_HOP_LIMIT = 1;
const MAX_HOP_LIMIT = 64;
const MAX_USER_DATA_BYTES = 16 * 1024;
const SSH_PORT = 22;
const HTTPS_PORT = 443;
const HTTP_PORT = 80;
/** Tags that AWS services own, which "Launch more like this" does not copy. */
const AWS_TAG_PREFIX = 'aws:';
const IPV4_CIDR_PATTERN =
  /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}\/(3[0-2]|[12]?\d)$/;
const BASE64_PATTERN = /^[A-Za-z0-9+/\s]*={0,2}\s*$/;

export type LaunchTenancy = NonNullable<LaunchSettingsInput['tenancy']>;

export interface LaunchTagDraft {
  key: string;
  value: string;
  resourceTypes: LaunchTagResourceType[];
}

export type FirewallChoice = 'create' | 'existing';
export type SshSource = 'anywhere' | 'custom';

/** The rule checkboxes of "Create security group". */
export interface WizardRulesDraft {
  allowSsh: boolean;
  sshSource: SshSource;
  sshCidr: string;
  allowHttps: boolean;
  allowHttp: boolean;
}

/**
 * The form state of every launch section. null means "not chosen": the console's "Select" in
 * the launch form, "Don't include in launch template" in the template forms.
 */
export interface LaunchDraft extends AdvancedDraft {
  /** The Name row comes first; it is the Name field. */
  tags: LaunchTagDraft[];
  imageId: string | null;
  instanceType: string | null;
  keyName: string | null;
  vpcId: string | null;
  subnetId: string | null;
  availabilityZone: string | null;
  autoAssignPublicIp: boolean | null;
  /** "Advanced network configuration"; empty leaves the one interface to EC2. */
  interfaces: NetworkInterfaceDraft[];
  firewall: FirewallChoice;
  securityGroupIds: string[];
  wizardRules: WizardRulesDraft;
  rootVolume: RootVolumeDraft | null;
  additionalVolumes: DataVolumeDraft[];
  iamInstanceProfileArn: string | null;
  shutdownBehavior: 'stop' | 'terminate' | null;
  hibernation: boolean | null;
  terminationProtection: boolean | null;
  monitoring: boolean | null;
  tenancy: LaunchTenancy | null;
  /** Only with the tenancy "host". */
  hostId: string | null;
  placementGroupName: string | null;
  metadataAccessible: Switch | null;
  metadataIpv6: Switch | null;
  metadataVersion: 'optional' | 'required' | null;
  /** As typed; empty is not chosen. */
  metadataHopLimit: string;
  metadataTags: Switch | null;
  userData: string;
  userDataEncoded: boolean;
}

export interface LaunchDraftErrors {
  imageId?: string;
  instanceType?: string;
  keyName?: string;
  subnetId?: string;
  availabilityZone?: string;
  securityGroupIds?: string;
  sshCidr?: string;
  rootVolume?: VolumeSettingsErrors;
  /** One entry per additional volume. */
  additionalVolumes?: Array<DataVolumeErrors | null>;
  interfaces?: NetworkInterfaceErrors[];
  interfaceLimit?: string;
  spot?: SpotDraftErrors;
  capacityReservation?: string;
  dedicatedHost?: string;
  metadataHopLimit?: string;
  userData?: string;
  /** One entry per tag row. */
  tags?: Array<string | null>;
  /** A template that includes nothing. */
  settings?: string;
}

export interface ValidationContext {
  mode: LaunchFormMode;
  /** "Launch instance from template": the template supplies what the form leaves out. */
  fromTemplate?: boolean;
  /** Create launch template's "Auto Scaling guidance". */
  autoScalingGuidance?: boolean;
  /** The zones that offer the chosen type; null while unknown. */
  instanceTypeZones?: readonly string[] | null;
  /** The zone of the chosen subnet. */
  subnetZone?: string | null;
  /** The chosen AMI: its root snapshot's size and the volumes it adds by itself. */
  image?: ImageSummary;
  /** What the network interfaces are checked against: the instance type and the subnets. */
  interfaces?: InterfaceContext;
  /** The account's Capacity Reservations, once the form needs them. */
  capacityReservations?: readonly CapacityReservationSummary[];
  /** The account's Dedicated Hosts, once the form needs them. */
  dedicatedHosts?: readonly DedicatedHost[];
  /** The account's key pair names; null while unknown. */
  keyNames?: readonly string[] | null;
}

const NO_INTERFACE_CONTEXT: InterfaceContext = {
  instanceType: undefined,
  cidrBlockOf: () => null,
};

const DEFAULT_WIZARD_RULES: WizardRulesDraft = {
  allowSsh: true,
  sshSource: 'anywhere',
  sshCidr: '',
  allowHttps: false,
  allowHttp: false,
};

const EMPTY_DRAFT: LaunchDraft = {
  ...EMPTY_ADVANCED_DRAFT,
  tags: [],
  imageId: null,
  instanceType: null,
  keyName: null,
  vpcId: null,
  subnetId: null,
  availabilityZone: null,
  autoAssignPublicIp: null,
  interfaces: [],
  firewall: 'existing',
  securityGroupIds: [],
  wizardRules: DEFAULT_WIZARD_RULES,
  rootVolume: null,
  additionalVolumes: [],
  iamInstanceProfileArn: null,
  shutdownBehavior: null,
  hibernation: null,
  terminationProtection: null,
  monitoring: null,
  tenancy: null,
  hostId: null,
  placementGroupName: null,
  metadataAccessible: null,
  metadataIpv6: null,
  metadataVersion: null,
  metadataHopLimit: '',
  metadataTags: null,
  userData: '',
  userDataEncoded: false,
};

export function createLaunchDraft(mode: LaunchFormMode, image?: ImageSummary): LaunchDraft {
  const draft = { ...EMPTY_DRAFT, imageId: image?.imageId ?? null };
  if (mode === 'template') return draft;
  return {
    ...draft,
    instanceType: DEFAULT_INSTANCE_TYPE,
    firewall: 'create',
    rootVolume: hasEbsRoot(image) ? defaultRootVolume(image) : null,
    shutdownBehavior: 'stop',
    metadataAccessible: 'enabled',
    metadataVersion: 'required',
    metadataHopLimit: DEFAULT_HOP_LIMIT,
  };
}

export function nameOf(tags: readonly LaunchTagDraft[]): string {
  return tags.find((tag) => tag.key === NAME_TAG_KEY)?.value ?? '';
}

/** Sets the Name row, which goes to instances unless the user picked other resource types. */
export function withName(tags: readonly LaunchTagDraft[], name: string): LaunchTagDraft[] {
  const existing = tags.find((tag) => tag.key === NAME_TAG_KEY);
  if (existing) {
    return name || existing.resourceTypes.length !== 1
      ? tags.map((tag) => (tag === existing ? { ...tag, value: name } : tag))
      : tags.filter((tag) => tag !== existing);
  }
  if (!name) return [...tags];
  return [{ key: NAME_TAG_KEY, value: name, resourceTypes: ['instance'] }, ...tags];
}

/** Base64 of the UTF-8 text, as EC2 stores user data. */
export function encodeBase64(text: string): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** The text of base64 user data, or null when it is not UTF-8 text. */
export function decodeBase64(base64: string): string | null {
  try {
    const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

function userDataOf(draft: LaunchDraft): string | undefined {
  if (!draft.userData) return undefined;
  return draft.userDataEncoded ? draft.userData.replace(/\s/g, '') : encodeBase64(draft.userData);
}

/** The lowest launch-wizard-<n> that is not taken. */
export function nextLaunchWizardName(groupNames: readonly string[]): string {
  const taken = new Set(groupNames);
  let number = 1;
  while (taken.has(`${LAUNCH_WIZARD_PREFIX}${number}`)) number += 1;
  return `${LAUNCH_WIZARD_PREFIX}${number}`;
}

export function toWizardSecurityGroup(
  draft: LaunchDraft,
  groupName: string,
  vpcId: string,
  now: Date,
): WizardSecurityGroupInput {
  const { wizardRules } = draft;
  const sshCidr = wizardRules.sshSource === 'anywhere' ? ANYWHERE_CIDR : wizardRules.sshCidr.trim();
  return {
    groupName,
    description: `${groupName} created ${now.toISOString()}`,
    vpcId,
    ingress: [
      ...(wizardRules.allowSsh ? [{ port: SSH_PORT, cidr: sshCidr }] : []),
      ...(wizardRules.allowHttps ? [{ port: HTTPS_PORT, cidr: ANYWHERE_CIDR }] : []),
      ...(wizardRules.allowHttp ? [{ port: HTTP_PORT, cidr: ANYWHERE_CIDR }] : []),
    ],
  };
}

/** True while a checked rule is open to every address, which the console warns about. */
export function opensToAnywhere(rules: WizardRulesDraft): boolean {
  return (rules.allowSsh && rules.sshSource === 'anywhere') || rules.allowHttps || rules.allowHttp;
}

function tagSpecificationsOf(tags: readonly LaunchTagDraft[]) {
  const specifications = (['instance', 'volume', 'network-interface'] as const).map(
    (resourceType) => ({
      resourceType,
      tags: tags
        .filter((tag) => tag.key.trim() && tag.resourceTypes.includes(resourceType))
        .map((tag) => ({ key: tag.key.trim(), value: tag.value })),
    }),
  );
  const used = specifications.filter((specification) => specification.tags.length > 0);
  return used.length > 0 ? used : undefined;
}

function metadataOptionsOf(draft: LaunchDraft): LaunchSettingsInput['metadataOptions'] {
  const options = {
    httpEndpoint: draft.metadataAccessible ?? undefined,
    httpProtocolIpv6: draft.metadataIpv6 ?? undefined,
    httpTokens: draft.metadataVersion ?? undefined,
    httpPutResponseHopLimit: draft.metadataHopLimit ? Number(draft.metadataHopLimit) : undefined,
    instanceMetadataTags: draft.metadataTags ?? undefined,
  };
  return Object.values(options).some((value) => value !== undefined)
    ? withoutUndefined(options)
    : undefined;
}

function withoutUndefined<Value extends object>(value: Value): Value {
  return Object.fromEntries(
    Object.entries(value).filter(([, field]) => field !== undefined),
  ) as Value;
}

/**
 * The API settings of a valid draft. A new security group is added by the API, so only chosen
 * groups are listed here.
 */
/** The first interface exists already, with a subnet, security groups and addresses of its own. */
export function usesExistingInterface(draft: LaunchDraft): boolean {
  return Boolean(draft.interfaces[0]?.networkInterfaceId);
}

export function toLaunchSettings(draft: LaunchDraft): LaunchSettingsInput {
  const placesInterface = !usesExistingInterface(draft);
  const existingGroups =
    placesInterface && draft.firewall === 'existing' && draft.securityGroupIds.length > 0
      ? draft.securityGroupIds
      : undefined;
  // EC2 refuses a public IP choice for an instance with several interfaces
  const canChoosePublicIp = placesInterface && draft.interfaces.length <= 1;
  return withoutUndefined({
    imageId: draft.imageId ?? undefined,
    instanceType: draft.instanceType ?? undefined,
    keyName: draft.keyName ?? undefined,
    securityGroupIds: existingGroups,
    subnetId: (placesInterface && draft.subnetId) || undefined,
    // A launch has no zone field: it is the zone of the template the launch started from
    availabilityZone: draft.subnetId ? undefined : (draft.availabilityZone ?? undefined),
    associatePublicIpAddress: (canChoosePublicIp ? draft.autoAssignPublicIp : null) ?? undefined,
    ...toInterfaceInputs(draft.interfaces),
    placementGroupName: draft.placementGroupName ?? undefined,
    tenancy: draft.tenancy ?? undefined,
    hostId: (draft.tenancy === HOST_TENANCY && draft.hostId) || undefined,
    rootVolume: toRootVolumeInput(draft.rootVolume),
    additionalVolumes: toDataVolumeInputs(draft.additionalVolumes),
    tagSpecifications: tagSpecificationsOf(draft.tags),
    iamInstanceProfileArn: draft.iamInstanceProfileArn ?? undefined,
    shutdownBehavior: draft.shutdownBehavior ?? undefined,
    hibernation: draft.hibernation ?? undefined,
    terminationProtection: draft.terminationProtection ?? undefined,
    monitoring: draft.monitoring ?? undefined,
    ...advancedSettingsOf(draft),
    metadataOptions: metadataOptionsOf(draft),
    userData: userDataOf(draft),
  });
}

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

type SettingName = keyof LaunchSettingsInput;

/**
 * The settings RunInstances keeps in one member. A request that has the member replaces the
 * template's as a whole, so a change to one of these sends all of them.
 */
const JOINT_SETTINGS: ReadonlyArray<readonly SettingName[]> = [
  ['rootVolume', 'additionalVolumes'],
  ['availabilityZone', 'placementGroupName', 'tenancy', 'hostId'],
  ['spot', 'reservedMarket'],
];

/** Joint too, once one side has network interfaces: EC2 refuses them next to a subnet or groups. */
const NETWORK_SETTINGS: readonly SettingName[] = [
  'subnetId',
  'securityGroupIds',
  'associatePublicIpAddress',
  'primaryInterface',
  'additionalInterfaces',
];

function hasInterfaces(settings: LaunchSettingsInput): boolean {
  return settings.primaryInterface !== undefined || settings.associatePublicIpAddress !== undefined;
}

/**
 * The fields of a launch from a template that differ from the template's own: only those go
 * into RunInstances as overrides. `placesInstance`: the API adds a subnet or a security group,
 * which must land on the template's network interface when it has one.
 */
export function settingsOverrides(
  current: LaunchSettingsInput,
  base: LaunchSettingsInput,
  placesInstance = false,
): LaunchSettingsInput {
  const areInterfacesJoint = hasInterfaces(current) || hasInterfaces(base);
  const jointSettings = areInterfacesJoint ? [...JOINT_SETTINGS, NETWORK_SETTINGS] : JOINT_SETTINGS;
  const names = new Set([...Object.keys(current), ...Object.keys(base)] as SettingName[]);
  const changed = [...names].filter((name) => !sameValue(current[name], base[name]));
  if (placesInstance && hasInterfaces(base)) changed.push('primaryInterface');
  const sent = changed.flatMap(
    (name) => jointSettings.find((joint) => joint.includes(name)) ?? [name],
  );
  const overrides = Object.fromEntries(sent.map((name) => [name, current[name]]));
  if (areInterfacesJoint && sent.includes('primaryInterface')) {
    overrides.primaryInterface ??= {};
  }
  return withoutUndefined(overrides);
}

/** The fields the base has and the current settings leave out ("Don't include" chosen). */
export function removedSettings(
  current: LaunchSettingsInput,
  base: LaunchSettingsInput,
): Array<keyof LaunchSettingsInput> {
  return (Object.keys(base) as Array<keyof LaunchSettingsInput>).filter(
    (key) => current[key] === undefined,
  );
}

function tenancyOf(value: string | null): LaunchTenancy | null {
  return (['default', 'dedicated', 'host'] as const).find((item) => item === value) ?? null;
}

function tagDraftsOf(specifications: LaunchTemplateData['tagSpecifications']): LaunchTagDraft[] {
  const rows: LaunchTagDraft[] = [];
  for (const specification of specifications) {
    const resourceType = specification.resourceType as LaunchTagResourceType;
    for (const tag of specification.tags) {
      const row = rows.find((item) => item.key === tag.key && item.value === tag.value);
      if (row) row.resourceTypes.push(resourceType);
      else rows.push({ key: tag.key, value: tag.value, resourceTypes: [resourceType] });
    }
  }
  // The Name row is the form's Name field, so it comes first
  return [
    ...rows.filter((row) => row.key === NAME_TAG_KEY),
    ...rows.filter((row) => row.key !== NAME_TAG_KEY),
  ];
}

/** The form filled from a template version; fields it leaves out stay not chosen. */
export function draftFromTemplateData(
  data: LaunchTemplateData,
  mode: LaunchFormMode,
  image?: ImageSummary,
): LaunchDraft {
  const userData = data.userData ? decodeBase64(data.userData) : null;
  const { rootVolume, additionalVolumes } = volumesFromTemplate(data.blockDevices, image);
  return {
    ...createLaunchDraft('template'),
    ...advancedDraftFrom(data),
    tags: tagDraftsOf(data.tagSpecifications),
    imageId: data.imageId,
    instanceType: data.instanceType,
    keyName: data.keyName,
    subnetId: data.subnetId,
    availabilityZone: data.availabilityZone,
    autoAssignPublicIp: data.associatePublicIpAddress,
    interfaces: interfacesFromTemplate(data.networkInterfaces),
    firewall: 'existing',
    securityGroupIds: data.securityGroupIds,
    // A launch needs a root volume to show; the template's or the AMI's own
    rootVolume:
      rootVolume ?? (mode === 'launch' && hasEbsRoot(image) ? defaultRootVolume(image) : null),
    additionalVolumes,
    iamInstanceProfileArn: data.iamInstanceProfileArn,
    shutdownBehavior:
      data.shutdownBehavior === 'stop' || data.shutdownBehavior === 'terminate'
        ? data.shutdownBehavior
        : null,
    hibernation: data.hibernation,
    terminationProtection: data.terminationProtection,
    monitoring: data.monitoring,
    tenancy: tenancyOf(data.tenancy),
    hostId: data.hostId,
    placementGroupName: data.placementGroupName,
    metadataAccessible: switchOf(data.metadataOptions?.httpEndpoint),
    metadataIpv6: switchOf(data.metadataOptions?.httpProtocolIpv6),
    metadataVersion:
      data.metadataOptions?.httpTokens === 'optional' ||
      data.metadataOptions?.httpTokens === 'required'
        ? data.metadataOptions.httpTokens
        : null,
    metadataHopLimit: data.metadataOptions?.httpPutResponseHopLimit
      ? String(data.metadataOptions.httpPutResponseHopLimit)
      : '',
    metadataTags: switchOf(data.metadataOptions?.instanceMetadataTags),
    userData: userData ?? data.userData ?? '',
    userDataEncoded: data.userData !== null && userData === null,
  };
}

function userTags(tags: readonly Ec2Tag[]): LaunchTagDraft[] {
  const copied = tags
    .filter((tag) => !tag.key.startsWith(AWS_TAG_PREFIX))
    .map((tag): LaunchTagDraft => ({ ...tag, resourceTypes: ['instance'] }));
  return [
    ...copied.filter((tag) => tag.key === NAME_TAG_KEY),
    ...copied.filter((tag) => tag.key !== NAME_TAG_KEY),
  ];
}

/**
 * "Launch more like this": the AMI, type, key, security groups, subnet, tags, user data,
 * monitoring, IAM profile and metadata options of the instance.
 */
export function draftFromInstance(
  instance: InstanceDetail,
  userData: string,
  image?: ImageSummary,
): LaunchDraft {
  const metadata = instance.metadataOptions;
  const hopLimit = metadata?.httpPutResponseHopLimit;
  return {
    ...createLaunchDraft('launch', image),
    tags: userTags(instance.tags),
    imageId: instance.imageId,
    instanceType: instance.instanceType ?? DEFAULT_INSTANCE_TYPE,
    keyName: instance.keyName,
    vpcId: instance.vpcId,
    subnetId: instance.subnetId,
    firewall: 'existing',
    securityGroupIds: instance.securityGroups.map((group) => group.groupId),
    iamInstanceProfileArn: instance.iamInstanceProfileArn,
    placementGroupName: instance.placementGroupName,
    tenancy: instance.tenancy === 'default' ? null : tenancyOf(instance.tenancy),
    hostId: instance.hostId,
    shutdownBehavior: instance.shutdownBehavior === 'terminate' ? 'terminate' : 'stop',
    terminationProtection: instance.terminationProtection || null,
    stopProtection: instance.stopProtection || null,
    ebsOptimized: instance.ebsOptimized || null,
    monitoring: instance.monitoring === 'enabled' || instance.monitoring === 'pending',
    metadataAccessible: switchOf(metadata?.httpEndpoint) ?? 'enabled',
    metadataIpv6: switchOf(metadata?.httpProtocolIpv6),
    metadataVersion:
      metadata?.httpTokens === 'optional' || metadata?.httpTokens === 'required'
        ? metadata.httpTokens
        : 'required',
    metadataHopLimit: hopLimit ? String(hopLimit) : DEFAULT_HOP_LIMIT,
    metadataTags: switchOf(metadata?.instanceMetadataTags),
    userData,
    userDataEncoded: false,
  };
}

/** The Unsupported message the emulator would give, before the launch is sent. */
export function zoneOfferingError(
  instanceType: string,
  zone: string,
  offeredZones: readonly string[],
  what: 'subnet' | 'zone',
): string | undefined {
  if (offeredZones.includes(zone)) return undefined;
  if (offeredZones.length === 0) {
    return `The instance type ${instanceType} is not offered in any Availability Zone.`;
  }
  const choices = offeredZones.join(', ');
  return what === 'subnet'
    ? `The instance type ${instanceType} is not offered in ${zone}, the zone of this subnet. Choose a subnet in ${choices}.`
    : `The instance type ${instanceType} is not offered in ${zone}. Choose ${choices}.`;
}

function validateTagRows(tags: readonly LaunchTagDraft[]): Array<string | null> {
  return tags.map((tag, index) => {
    const key = tag.key.trim();
    if (!key) return 'Enter a tag key.';
    if (tags.slice(0, index).some((other) => other.key.trim() === key)) {
      return 'Tag keys must be unique.';
    }
    if (tag.resourceTypes.length === 0) return 'Choose at least one resource type.';
    return null;
  });
}

/** The decoded size of the user data, or null when "already base64 encoded" text is not base64. */
function userDataBytes(draft: LaunchDraft): number | null {
  if (!draft.userDataEncoded) return new TextEncoder().encode(draft.userData).length;
  if (!BASE64_PATTERN.test(draft.userData)) return null;
  try {
    return atob(draft.userData.replace(/\s/g, '')).length;
  } catch {
    return null;
  }
}

function validateUserData(draft: LaunchDraft): string | undefined {
  if (!draft.userData) return undefined;
  const bytes = userDataBytes(draft);
  if (bytes === null) return 'The user data is not valid base64.';
  return bytes > MAX_USER_DATA_BYTES ? 'User data is limited to 16 KB.' : undefined;
}

export function validateLaunchDraft(
  draft: LaunchDraft,
  context: ValidationContext,
): LaunchDraftErrors {
  const errors: LaunchDraftErrors = {};
  const isLaunch = context.mode === 'launch';
  const needsImage = isLaunch ? !context.fromTemplate : Boolean(context.autoScalingGuidance);
  if (needsImage && !draft.imageId) errors.imageId = 'Select an AMI.';
  if (isLaunch && !context.fromTemplate && !draft.instanceType) {
    errors.instanceType = 'Select an instance type.';
  }
  // The emulator launches with a key name it does not know, so the form checks it instead
  if (draft.keyName && context.keyNames && !context.keyNames.includes(draft.keyName)) {
    errors.keyName = `The key pair ${draft.keyName} does not exist. Select a key pair or create a new one.`;
  }
  const zones = context.instanceTypeZones;
  if (draft.instanceType && zones) {
    if (draft.subnetId && context.subnetZone) {
      errors.subnetId = zoneOfferingError(draft.instanceType, context.subnetZone, zones, 'subnet');
    } else if (!isLaunch && draft.availabilityZone) {
      errors.availabilityZone = zoneOfferingError(
        draft.instanceType,
        draft.availabilityZone,
        zones,
        'zone',
      );
    }
  }
  if (
    isLaunch &&
    !context.fromTemplate &&
    !usesExistingInterface(draft) &&
    draft.firewall === 'existing' &&
    draft.securityGroupIds.length === 0
  ) {
    errors.securityGroupIds = 'Select at least one security group.';
  }
  const { wizardRules } = draft;
  if (
    draft.firewall === 'create' &&
    wizardRules.allowSsh &&
    wizardRules.sshSource === 'custom' &&
    !IPV4_CIDR_PATTERN.test(wizardRules.sshCidr.trim())
  ) {
    errors.sshCidr = 'Enter a valid CIDR block, such as 203.0.113.0/24.';
  }
  if (draft.rootVolume) {
    errors.rootVolume = validateRootVolume(draft.rootVolume, minRootSizeOf(context.image));
  }
  errors.additionalVolumes = validateDataVolumes(draft.additionalVolumes, [
    ...(draft.rootVolume ? [draft.rootVolume.deviceName] : []),
    ...imageDataVolumes(context.image).map((device) => device.deviceName ?? ''),
  ]);
  const interfaceContext = context.interfaces ?? NO_INTERFACE_CONTEXT;
  errors.interfaces = validateInterfaces(draft.interfaces, interfaceContext);
  const interfaceLimit = interfaceLimitOf(interfaceContext.instanceType);
  if (interfaceLimit !== null && draft.interfaces.length > interfaceLimit) {
    errors.interfaceLimit = `${draft.instanceType} supports up to ${interfaceLimit} network interfaces.`;
  }
  errors.spot = validateSpotDraft(draft.spot, new Date());
  // Without a subnet the zone of the template counts
  const subnetZone = context.subnetZone ?? draft.availabilityZone;
  errors.capacityReservation = validateReservation(draft, {
    reservations: context.capacityReservations,
    needs: reservationNeedsOf(draft, context.image?.platformDetails ?? null),
    subnetZone,
    tenancy: draft.tenancy,
    isLaunch,
  });
  errors.dedicatedHost = validateHost(draft, {
    hosts: context.dedicatedHosts,
    subnetZone,
    isLaunch,
  });
  if (draft.metadataHopLimit) {
    const hopLimit = Number(draft.metadataHopLimit);
    if (!Number.isInteger(hopLimit) || hopLimit < MIN_HOP_LIMIT || hopLimit > MAX_HOP_LIMIT) {
      errors.metadataHopLimit = 'Enter a hop limit from 1 to 64.';
    }
  }
  errors.userData = validateUserData(draft);
  const tagErrors = validateTagRows(draft.tags);
  if (tagErrors.some(Boolean)) errors.tags = tagErrors;
  return withoutUndefined(errors);
}

/** How the forms name each setting, for messages about them. */
const SETTING_LABELS: Readonly<Record<SettingName, string>> = {
  imageId: 'AMI',
  instanceType: 'Instance type',
  keyName: 'Key pair',
  securityGroupIds: 'Security groups',
  subnetId: 'Subnet',
  availabilityZone: 'Availability Zone',
  associatePublicIpAddress: 'Auto-assign public IP',
  primaryInterface: 'Network interfaces',
  additionalInterfaces: 'Network interfaces',
  placementGroupName: 'Placement group',
  tenancy: 'Tenancy',
  hostId: 'Tenancy host ID',
  rootVolume: 'Storage (volumes)',
  additionalVolumes: 'Storage (volumes)',
  tagSpecifications: 'Tags',
  iamInstanceProfileArn: 'IAM instance profile',
  shutdownBehavior: 'Shutdown behavior',
  hibernation: 'Stop - Hibernate behavior',
  terminationProtection: 'Termination protection',
  stopProtection: 'Stop protection',
  monitoring: 'Detailed CloudWatch monitoring',
  hostnameOptions: 'Hostname type',
  autoRecovery: 'Instance auto-recovery',
  cpuCredits: 'Credit specification',
  ebsOptimized: 'EBS-optimized instance',
  bandwidthWeighting: 'Instance bandwidth configuration',
  spot: 'Purchasing option',
  reservedMarket: 'Purchasing option',
  capacityReservation: 'Capacity reservation',
  nitroEnclave: 'Nitro Enclave',
  cpuOptions: 'CPU options',
  metadataOptions: 'Metadata options',
  userData: 'User data',
};

/**
 * What a launch from a template cannot take away: RunInstances overrides a setting of the
 * template with another value, but has no way to say "none".
 */
export function keptTemplateSettings(
  current: LaunchSettingsInput,
  base: LaunchSettingsInput,
): string[] {
  const kept = removedSettings(current, base).filter((name) => {
    if (hasInterfaces(base) && NETWORK_SETTINGS.includes(name)) return false;
    const joint = JOINT_SETTINGS.find((names) => names.includes(name)) ?? [];
    // The member that holds both is sent without it
    return !joint.some((other) => current[other] !== undefined);
  });
  return [...new Set(kept.map((name) => SETTING_LABELS[name]))];
}

export function hasDraftErrors(errors: LaunchDraftErrors): boolean {
  return Object.keys(errors).length > 0;
}
