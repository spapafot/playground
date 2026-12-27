import {
  type AddOnRequest,
  CreateInstancesCommand,
  CreateInstancesFromSnapshotCommand,
  DeleteInstanceCommand,
  type Disk,
  GetInstanceAccessDetailsCommand,
  GetInstanceCommand,
  GetInstancePortStatesCommand,
  GetInstancesCommand,
  GetOperationsForResourceCommand,
  type Instance,
  type InstanceAccessDetails,
  type InstancePortInfo,
  type InstancePortState,
  type Operation,
  type PortInfo,
  PutInstancePublicPortsCommand,
  RebootInstanceCommand,
  SetIpAddressTypeCommand,
  StartInstanceCommand,
  StopInstanceCommand,
} from '@aws-sdk/client-lightsail';
import { applyListEdit, assertLoadedState } from '../../shared/loaded-state.js';
import {
  AUTO_SNAPSHOT_ADD_ON,
  type LightsailAddOn,
  toAddOn,
} from '../auto-snapshots/auto-snapshots-service.js';
import { type InstanceBundle, listBlueprints, listBundles } from '../catalog/catalog-service.js';
import type { LightsailContext } from '../lightsail-context.js';
import {
  type LightsailLocation,
  type LightsailTag,
  type LightsailTagInput,
  toIso,
  toLocation,
  toSdkTags,
  toTags,
} from '../lightsail-mappers.js';
import { collectPages } from '../lightsail-pages.js';
import {
  ipv6OnlyBlueprintProblem,
  isIpv6Only,
  planProblem,
  snapshotSizeProblem,
} from './instance-plan.js';
import { getInstanceSnapshot } from './instance-snapshots-service.js';
import { LightsailRequestError } from './lightsail-request-error.js';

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
  publicIpAddress: string | null;
  privateIpAddress: string | null;
  ipv6Addresses: string[];
  isStaticIp: boolean;
  cpuCount: number | null;
  ramSizeInGb: number | null;
  /** The size of the system disk. */
  diskSizeInGb: number | null;
  username: string | null;
  sshKeyName: string | null;
  tags: LightsailTag[];
}

/**
 * One firewall rule. tcp and udp rules hold a port range; icmp rules hold the ICMP type in
 * fromPort and the code in toPort (-1 for all); "all" opens every protocol and port.
 */
export interface FirewallRule {
  /** tcp, udp, all, icmp, icmpv6. */
  protocol: string;
  fromPort: number;
  toPort: number;
  cidrs: string[];
  ipv6Cidrs: string[];
  /** "lightsail-connect" for the console's browser SSH; kept so a save does not drop it. */
  cidrListAliases: string[];
}

/** A rule as GetInstancePortStates reports it, with its open / closed state. */
export interface FirewallRuleState extends FirewallRule {
  state: string | null;
}

/** The system disk or an attached block storage disk. */
export interface InstanceDisk {
  name: string | null;
  path: string | null;
  sizeInGb: number | null;
  iops: number | null;
  isSystemDisk: boolean;
  state: string | null;
}

/** The instance page: the summary plus firewall rules, add-ons, transfer and disks. */
export interface InstanceDetail extends InstanceSummary {
  supportCode: string | null;
  /** dualstack, ipv4 or ipv6. */
  ipAddressType: string | null;
  ports: FirewallRule[];
  addOns: LightsailAddOn[];
  monthlyTransferInGb: number | null;
  disks: InstanceDisk[];
}

export interface HostKeyFingerprint {
  algorithm: string | null;
  fingerprintSha1: string | null;
  fingerprintSha256: string | null;
}

/** How to connect with an SSH client. The temporary key and certificate are never returned. */
export interface InstanceAccessInfo {
  instanceName: string;
  protocol: string | null;
  ipAddress: string | null;
  ipv6Addresses: string[];
  username: string | null;
  hostKeys: HostKeyFingerprint[];
}

export interface InstanceOperation {
  id: string;
  operationType: string | null;
  status: string | null;
  createdAt: string | null;
  statusChangedAt: string | null;
  isTerminal: boolean;
  errorCode: string | null;
  errorDetails: string | null;
}

export interface CreateInstancesInput {
  instanceNames: string[];
  availabilityZone: string;
  bundleId: string;
  /** Required unless instanceSnapshotName is given. */
  blueprintId?: string;
  /** Creates the instances from this instance snapshot instead of a blueprint. */
  instanceSnapshotName?: string;
  /** Omit for the default key pair (LightsailDefaultKeyPair). */
  keyPairName?: string;
  userData?: string;
  tags: LightsailTagInput[];
  automaticSnapshots: boolean;
  /** The daily time in UTC, "HH:00"; the emulator picks 06:00 when it is omitted. */
  snapshotTimeOfDay?: string;
}

function toFirewallRule(port: InstancePortInfo | InstancePortState): FirewallRule {
  return {
    protocol: port.protocol ?? 'tcp',
    fromPort: port.fromPort ?? 0,
    toPort: port.toPort ?? 0,
    cidrs: port.cidrs ?? [],
    ipv6Cidrs: port.ipv6Cidrs ?? [],
    cidrListAliases: port.cidrListAliases ?? [],
  };
}

export function toFirewallRuleState(port: InstancePortState): FirewallRuleState {
  return { ...toFirewallRule(port), state: port.state ?? null };
}

export function toSdkPortInfo(rule: FirewallRule): PortInfo {
  return {
    protocol: rule.protocol as PortInfo['protocol'],
    fromPort: rule.fromPort,
    toPort: rule.toPort,
    cidrs: rule.cidrs,
    ipv6Cidrs: rule.ipv6Cidrs,
    cidrListAliases: rule.cidrListAliases.length > 0 ? rule.cidrListAliases : undefined,
  };
}

function toInstanceDisk(disk: Disk): InstanceDisk {
  return {
    name: disk.name ?? null,
    path: disk.path ?? null,
    sizeInGb: disk.sizeInGb ?? null,
    iops: disk.iops ?? null,
    isSystemDisk: disk.isSystemDisk ?? false,
    state: disk.state ?? null,
  };
}

export function toInstanceSummary(instance: Instance, region: string): InstanceSummary {
  const systemDisk = instance.hardware?.disks?.find((disk) => disk.isSystemDisk);
  return {
    name: instance.name ?? '',
    arn: instance.arn ?? null,
    createdAt: toIso(instance.createdAt),
    location: toLocation(instance.location, region),
    blueprintId: instance.blueprintId ?? null,
    blueprintName: instance.blueprintName ?? null,
    bundleId: instance.bundleId ?? null,
    state: instance.state?.name ?? 'unknown',
    publicIpAddress: instance.publicIpAddress ?? null,
    privateIpAddress: instance.privateIpAddress ?? null,
    ipv6Addresses: instance.ipv6Addresses ?? [],
    isStaticIp: instance.isStaticIp ?? false,
    cpuCount: instance.hardware?.cpuCount ?? null,
    ramSizeInGb: instance.hardware?.ramSizeInGb ?? null,
    diskSizeInGb: systemDisk?.sizeInGb ?? null,
    username: instance.username ?? null,
    sshKeyName: instance.sshKeyName ?? null,
    tags: toTags(instance.tags),
  };
}

export function toInstanceDetail(instance: Instance, region: string): InstanceDetail {
  const disks = (instance.hardware?.disks ?? []).map(toInstanceDisk);
  return {
    ...toInstanceSummary(instance, region),
    supportCode: instance.supportCode ?? null,
    ipAddressType: instance.ipAddressType ?? null,
    ports: (instance.networking?.ports ?? []).map(toFirewallRule),
    addOns: (instance.addOns ?? []).map(toAddOn),
    monthlyTransferInGb: instance.networking?.monthlyTransfer?.gbPerMonthAllocated ?? null,
    // The system disk first, then the attached disks by device path
    disks: disks.sort(
      (first, second) =>
        Number(second.isSystemDisk) - Number(first.isSystemDisk) ||
        (first.path ?? '').localeCompare(second.path ?? ''),
    ),
  };
}

/** Only what an SSH client needs; privateKey, certKey and password are left out on purpose. */
export function toInstanceAccessInfo(details: InstanceAccessDetails): InstanceAccessInfo {
  return {
    instanceName: details.instanceName ?? '',
    protocol: details.protocol ?? null,
    ipAddress: details.ipAddress ?? null,
    ipv6Addresses: details.ipv6Addresses ?? [],
    username: details.username ?? null,
    hostKeys: (details.hostKeys ?? []).map((hostKey) => ({
      algorithm: hostKey.algorithm ?? null,
      fingerprintSha1: hostKey.fingerprintSHA1 ?? null,
      fingerprintSha256: hostKey.fingerprintSHA256 ?? null,
    })),
  };
}

export function toInstanceOperation(operation: Operation): InstanceOperation {
  return {
    id: operation.id ?? '',
    operationType: operation.operationType ?? null,
    status: operation.status ?? null,
    createdAt: toIso(operation.createdAt),
    statusChangedAt: toIso(operation.statusChangedAt),
    isTerminal: operation.isTerminal ?? false,
    errorCode: operation.errorCode ?? null,
    errorDetails: operation.errorDetails ?? null,
  };
}

function autoSnapshotAddOns(input: CreateInstancesInput): AddOnRequest[] | undefined {
  if (!input.automaticSnapshots) return undefined;
  return [
    {
      addOnType: AUTO_SNAPSHOT_ADD_ON,
      autoSnapshotAddOnRequest: input.snapshotTimeOfDay
        ? { snapshotTimeOfDay: input.snapshotTimeOfDay }
        : undefined,
    },
  ];
}

export async function listInstances(context: LightsailContext): Promise<InstanceSummary[]> {
  const instances = await collectPages(async (pageToken) => {
    const output = await context.lightsail().send(new GetInstancesCommand({ pageToken }));
    return { items: output.instances, nextPageToken: output.nextPageToken };
  });
  return instances.map((instance) => toInstanceSummary(instance, context.region));
}

export async function countInstances(context: LightsailContext): Promise<number> {
  return (await listInstances(context)).length;
}

export async function getInstance(
  context: LightsailContext,
  instanceName: string,
): Promise<InstanceDetail> {
  const output = await context.lightsail().send(new GetInstanceCommand({ instanceName }));
  return toInstanceDetail(output.instance ?? {}, context.region);
}

/**
 * Answers the bundle, after checking the size against the image the way AWS does (the emulator checks neither): the
 * blueprint of a new instance, or the blueprint and disk size a snapshot was taken from.
 */
async function readFittingBundle(
  context: LightsailContext,
  input: CreateInstancesInput,
): Promise<InstanceBundle> {
  const snapshot = input.instanceSnapshotName
    ? await getInstanceSnapshot(context, input.instanceSnapshotName)
    : null;
  const blueprintId = snapshot?.fromBlueprintId ?? input.blueprintId;
  const [blueprints, bundles] = await Promise.all([listBlueprints(context), listBundles(context)]);
  const bundle = bundles.find((candidate) => candidate.bundleId === input.bundleId);
  if (!bundle) {
    throw new LightsailRequestError(
      'InvalidInputException',
      `There is no bundle ${input.bundleId}.`,
    );
  }
  const blueprint = blueprints.find((candidate) => candidate.blueprintId === blueprintId);
  // A snapshot of a since-retired blueprint is checked on its disk size only
  if (!blueprint && !snapshot) {
    throw new LightsailRequestError(
      'InvalidInputException',
      `There is no blueprint ${blueprintId ?? ''}.`,
    );
  }
  const problem =
    (blueprint ? planProblem(blueprint, bundle) : null) ??
    (snapshot ? snapshotSizeProblem(snapshot.name, snapshot.sizeInGb, bundle) : null);
  if (problem) throw new LightsailRequestError('InvalidInputException', problem);
  return bundle;
}

/** Creates one or more instances from a blueprint or an instance snapshot; they start pending. */
export async function createInstances(
  context: LightsailContext,
  input: CreateInstancesInput,
): Promise<InstanceSummary[]> {
  const bundle = await readFittingBundle(context, input);
  const common = {
    instanceNames: input.instanceNames,
    availabilityZone: input.availabilityZone,
    bundleId: input.bundleId,
    // Left out, an instance on an IPv6-only plan gets a public IPv4 address all the same
    ipAddressType: isIpv6Only(bundle) ? ('ipv6' as const) : undefined,
    keyPairName: input.keyPairName,
    userData: input.userData,
    tags: toSdkTags(input.tags),
    addOns: autoSnapshotAddOns(input),
  };
  if (input.instanceSnapshotName) {
    await context.lightsail().send(
      new CreateInstancesFromSnapshotCommand({
        ...common,
        instanceSnapshotName: input.instanceSnapshotName,
      }),
    );
  } else {
    await context
      .lightsail()
      .send(new CreateInstancesCommand({ ...common, blueprintId: input.blueprintId }));
  }
  return Promise.all(
    input.instanceNames.map(async (instanceName) => {
      const output = await context.lightsail().send(new GetInstanceCommand({ instanceName }));
      return toInstanceSummary(output.instance ?? {}, context.region);
    }),
  );
}

/** Also detaches the instance's disks and static IP. */
export async function deleteInstance(
  context: LightsailContext,
  instanceName: string,
  forceDeleteAddOns: boolean,
): Promise<void> {
  await context.lightsail().send(new DeleteInstanceCommand({ instanceName, forceDeleteAddOns }));
}

export async function startInstance(
  context: LightsailContext,
  instanceName: string,
): Promise<void> {
  await context.lightsail().send(new StartInstanceCommand({ instanceName }));
}

/** Stopping a stopped instance succeeds; the public IP changes on the next start. */
export async function stopInstance(context: LightsailContext, instanceName: string): Promise<void> {
  await context.lightsail().send(new StopInstanceCommand({ instanceName }));
}

/** Refused while the instance is stopping or stopped (OperationFailureException, 409). */
export async function rebootInstance(
  context: LightsailContext,
  instanceName: string,
): Promise<void> {
  await context.lightsail().send(new RebootInstanceCommand({ instanceName }));
}

export async function getInstanceAccessInfo(
  context: LightsailContext,
  instanceName: string,
): Promise<InstanceAccessInfo> {
  const output = await context
    .lightsail()
    .send(new GetInstanceAccessDetailsCommand({ instanceName, protocol: 'ssh' }));
  return toInstanceAccessInfo(output.accessDetails ?? {});
}

export async function getPortStates(
  context: LightsailContext,
  instanceName: string,
): Promise<FirewallRuleState[]> {
  const output = await context.lightsail().send(new GetInstancePortStatesCommand({ instanceName }));
  return (output.portStates ?? []).map(toFirewallRuleState);
}

export interface InstanceIpAddressTypeInput {
  /** ipv4 (IPv6 is off), dualstack or ipv6 (no IPv4 address). */
  ipAddressType: 'ipv4' | 'dualstack' | 'ipv6';
  loaded?: string | null;
}

/**
 * Changes which public addresses the instance has. A change to or from ipv6 is a change of the
 * plan on AWS, which the request has to accept; the emulator asks for that too but keeps the plan.
 * It refuses ipv6 while a static IP is attached.
 */
export async function setInstanceIpAddressType(
  context: LightsailContext,
  instanceName: string,
  { ipAddressType, loaded }: InstanceIpAddressTypeInput,
): Promise<void> {
  const instance = await getInstance(context, instanceName);
  assertLoadedState(`The networking type of ${instanceName}`, loaded, instance.ipAddressType);
  if (ipAddressType === 'ipv6') {
    const blueprints = await listBlueprints(context);
    const blueprint = blueprints.find(({ blueprintId }) => blueprintId === instance.blueprintId);
    if (blueprint && !blueprint.supportsIpv6Only) {
      throw new LightsailRequestError(
        'InvalidInputException',
        ipv6OnlyBlueprintProblem(blueprint.name),
      );
    }
  }
  const changesPlan = ipAddressType === 'ipv6' || instance.ipAddressType === 'ipv6';
  await context.lightsail().send(
    new SetIpAddressTypeCommand({
      resourceType: 'Instance',
      resourceName: instanceName,
      ipAddressType,
      acceptBundleUpdate: changesPlan || undefined,
    }),
  );
}

const SOURCE_FIELDS = ['cidrs', 'ipv6Cidrs', 'cidrListAliases'] as const;
type FirewallOpening = [
  protocol: string,
  fromPort: number,
  toPort: number,
  sourceField: (typeof SOURCE_FIELDS)[number],
  source: string,
];

/** One text for each source of each rule: what stands for itself in a firewall. */
function toOpenings(rules: readonly FirewallRule[]): string[] {
  return rules.flatMap((rule) =>
    SOURCE_FIELDS.flatMap((field) =>
      rule[field].map((source) => {
        const opening: FirewallOpening = [rule.protocol, rule.fromPort, rule.toPort, field, source];
        return JSON.stringify(opening);
      }),
    ),
  );
}

/** The rules again, with the sources of the same protocol and ports in one rule. */
function toRules(openings: readonly string[]): FirewallRule[] {
  const rules = new Map<string, FirewallRule>();
  for (const opening of openings) {
    const [protocol, fromPort, toPort, field, source] = JSON.parse(opening) as FirewallOpening;
    const key = `${protocol}:${fromPort}:${toPort}`;
    const rule = rules.get(key) ?? {
      protocol,
      fromPort,
      toPort,
      cidrs: [],
      ipv6Cidrs: [],
      cidrListAliases: [],
    };
    rule[field].push(source);
    rules.set(key, rule);
  }
  return [...rules.values()];
}

function familyOf(opening: string): 'ipv4' | 'ipv6' {
  const [, , , field] = JSON.parse(opening) as FirewallOpening;
  return field === 'ipv6Cidrs' ? 'ipv6' : 'ipv4';
}

/** The rule of one firewall table that an opening is part of: IPv4 and IPv6 have their own. */
function tableRuleOf(opening: string): string {
  const [protocol, fromPort, toPort] = JSON.parse(opening) as FirewallOpening;
  return JSON.stringify([protocol, fromPort, toPort, familyOf(opening)]);
}

/**
 * The stored openings that a save can send again. An instance keeps all its rules when it loses
 * its IPv4 or IPv6 address, but then no save may name sources of that family.
 */
function openingsWithAddress(
  openings: readonly string[],
  ipAddressType: string | null,
): readonly string[] {
  if (ipAddressType !== 'ipv4' && ipAddressType !== 'ipv6') return openings;
  return openings.filter((opening) => familyOf(opening) === ipAddressType);
}

/**
 * An edited rule is saved as the user saw it, so it has to be the one that is stored: a port that
 * was closed elsewhere must not open again. A save that only removes sources needs no check, and
 * neither does a rule that the page did not show.
 */
function assertLoadedRules(
  instanceName: string,
  { current, loaded, desired }: Record<'current' | 'loaded' | 'desired', readonly string[]>,
): void {
  const added = desired.filter((opening) => !loaded.includes(opening));
  if (added.length === 0) return;
  const removed = loaded.filter((opening) => !desired.includes(opening));
  const sourcesOf = (openings: readonly string[], rule: string) =>
    openings.filter((opening) => tableRuleOf(opening) === rule).sort();
  for (const rule of new Set([...removed, ...added].map(tableRuleOf))) {
    const opened = sourcesOf(loaded, rule);
    if (opened.length > 0) {
      assertLoadedState(`The firewall of ${instanceName}`, opened, sourcesOf(current, rule));
    }
  }
}

/**
 * Saves the firewall rules of the instance; an empty list closes every port. The call replaces
 * every rule. With `loaded`, the rules that the page showed, only the sources that the user added
 * and removed are applied to the rules as they are now.
 */
export async function putPublicPorts(
  context: LightsailContext,
  instanceName: string,
  { ports, loaded }: { ports: readonly FirewallRule[]; loaded?: readonly FirewallRule[] },
): Promise<void> {
  let rules = ports;
  if (loaded) {
    const [stored, { ipAddressType }] = await Promise.all([
      getPortStates(context, instanceName),
      getInstance(context, instanceName),
    ]);
    const edit = {
      current: toOpenings(stored),
      loaded: toOpenings(loaded),
      desired: toOpenings(ports),
    };
    assertLoadedRules(instanceName, edit);
    const kept = openingsWithAddress(edit.current, ipAddressType);
    rules = toRules(applyListEdit(kept, edit.loaded, edit.desired));
  }
  await context
    .lightsail()
    .send(new PutInstancePublicPortsCommand({ instanceName, portInfos: rules.map(toSdkPortInfo) }));
}

/** The History tab, newest first. A missing resource answers an empty list. */
export async function listOperations(
  context: LightsailContext,
  resourceName: string,
): Promise<InstanceOperation[]> {
  const operations = await collectPages(async (pageToken) => {
    const output = await context
      .lightsail()
      .send(new GetOperationsForResourceCommand({ resourceName, pageToken }));
    return { items: output.operations, nextPageToken: output.nextPageToken };
  });
  return operations
    .map(toInstanceOperation)
    .sort((first, second) => (second.createdAt ?? '').localeCompare(first.createdAt ?? ''));
}
