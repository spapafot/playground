import {
  CreateTrafficMirrorFilterCommand,
  CreateTrafficMirrorFilterRuleCommand,
  DeleteTrafficMirrorFilterCommand,
  DeleteTrafficMirrorFilterRuleCommand,
  DescribeTrafficMirrorFilterRulesCommand,
  DescribeTrafficMirrorFiltersCommand,
  type EC2Client,
  ModifyTrafficMirrorFilterNetworkServicesCommand,
  ModifyTrafficMirrorFilterRuleCommand,
  paginateDescribeTrafficMirrorFilters,
  type TrafficDirection,
  type TrafficMirrorFilter,
  type TrafficMirrorFilterRule,
  TrafficMirrorFilterRuleField,
  TrafficMirrorNetworkService,
  type TrafficMirrorPortRange,
  type TrafficMirrorRuleAction,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toTags } from '../../ec2/ec2-mappers.js';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { notFoundError } from '../vpc-errors.js';
import { collect } from '../vpc-pages.js';
import { nameTagSpecifications } from '../vpc-tags.js';

export interface PortRange {
  from: number;
  to: number;
}

const PROTOCOLS_WITH_PORTS: ReadonlySet<number | null> = new Set([6, 17]);

/** Only TCP and UDP have ports. */
export function canHavePorts(protocol: number | null): boolean {
  return PROTOCOLS_WITH_PORTS.has(protocol);
}

export interface MirrorRuleSettings {
  ruleNumber: number;
  ruleAction: TrafficMirrorRuleAction;
  /** A protocol number; null for all protocols. */
  protocol: number | null;
  /** null for all ports. */
  sourcePortRange: PortRange | null;
  destinationPortRange: PortRange | null;
  sourceCidrBlock: string;
  destinationCidrBlock: string;
  description: string | null;
}

export interface MirrorRuleSummary {
  ruleId: string;
  ruleNumber: number | null;
  ruleAction: string | null;
  protocol: number | null;
  sourcePortRange: PortRange | null;
  destinationPortRange: PortRange | null;
  sourceCidrBlock: string | null;
  destinationCidrBlock: string | null;
  description: string | null;
}

export interface TrafficMirrorFilterSummary {
  trafficMirrorFilterId: string;
  name: string | null;
  description: string | null;
  /** Whether the traffic of the Amazon DNS server is mirrored too. */
  mirrorsAmazonDns: boolean;
  inboundRules: MirrorRuleSummary[];
  outboundRules: MirrorRuleSummary[];
  tags: Ec2Tag[];
}

export interface CreateTrafficMirrorFilterInput {
  name?: string;
  description?: string;
  mirrorsAmazonDns: boolean;
  inboundRules: MirrorRuleSettings[];
  outboundRules: MirrorRuleSettings[];
  tags: Ec2Tag[];
}

function toPortRange(range: TrafficMirrorPortRange | undefined): PortRange | null {
  return range?.FromPort === undefined || range.ToPort === undefined
    ? null
    : { from: range.FromPort, to: range.ToPort };
}

function toRuleSummary(rule: TrafficMirrorFilterRule): MirrorRuleSummary {
  return {
    ruleId: rule.TrafficMirrorFilterRuleId ?? '',
    ruleNumber: rule.RuleNumber ?? null,
    ruleAction: rule.RuleAction ?? null,
    protocol: rule.Protocol ?? null,
    sourcePortRange: toPortRange(rule.SourcePortRange),
    destinationPortRange: toPortRange(rule.DestinationPortRange),
    sourceCidrBlock: rule.SourceCidrBlock ?? null,
    destinationCidrBlock: rule.DestinationCidrBlock ?? null,
    description: rule.Description || null,
  };
}

function toRuleSummaries(rules: TrafficMirrorFilterRule[] | undefined): MirrorRuleSummary[] {
  return (rules ?? [])
    .map(toRuleSummary)
    .sort((first, second) => (first.ruleNumber ?? 0) - (second.ruleNumber ?? 0));
}

function toFilterSummary(filter: TrafficMirrorFilter): TrafficMirrorFilterSummary {
  return {
    trafficMirrorFilterId: filter.TrafficMirrorFilterId ?? '',
    name: nameFromTags(filter.Tags),
    description: filter.Description || null,
    mirrorsAmazonDns:
      filter.NetworkServices?.includes(TrafficMirrorNetworkService.amazon_dns) ?? false,
    inboundRules: toRuleSummaries(filter.IngressFilterRules),
    outboundRules: toRuleSummaries(filter.EgressFilterRules),
    tags: toTags(filter.Tags),
  };
}

export async function listTrafficMirrorFilters(
  client: EC2Client,
): Promise<TrafficMirrorFilterSummary[]> {
  const filters = await collect(
    paginateDescribeTrafficMirrorFilters({ client }, {}),
    (page) => page.TrafficMirrorFilters,
  );
  return filters.map(toFilterSummary);
}

export async function getTrafficMirrorFilter(
  client: EC2Client,
  filterId: string,
): Promise<TrafficMirrorFilterSummary> {
  const output = await client.send(
    new DescribeTrafficMirrorFiltersCommand({ TrafficMirrorFilterIds: [filterId] }),
  );
  const filter = output.TrafficMirrorFilters?.[0];
  if (!filter) {
    throw notFoundError('InvalidTrafficMirrorFilterId.NotFound', 'traffic mirror filter', filterId);
  }
  return toFilterSummary(filter);
}

function toPortRangeInput(range: PortRange | null | undefined) {
  return !range ? undefined : { FromPort: range.from, ToPort: range.to };
}

function toRuleInput(rule: Partial<MirrorRuleSettings>) {
  return {
    RuleNumber: rule.ruleNumber,
    RuleAction: rule.ruleAction,
    Protocol: rule.protocol ?? undefined,
    SourcePortRange: toPortRangeInput(rule.sourcePortRange),
    DestinationPortRange: toPortRangeInput(rule.destinationPortRange),
    SourceCidrBlock: rule.sourceCidrBlock,
    DestinationCidrBlock: rule.destinationCidrBlock,
    Description: rule.description ?? undefined,
  };
}

export async function createMirrorRule(
  client: EC2Client,
  filterId: string,
  direction: TrafficDirection,
  rule: MirrorRuleSettings,
): Promise<MirrorRuleSummary> {
  const output = await client.send(
    new CreateTrafficMirrorFilterRuleCommand({
      TrafficMirrorFilterId: filterId,
      TrafficDirection: direction,
      ...toRuleInput(rule),
    }),
  );
  return toRuleSummary(output.TrafficMirrorFilterRule ?? {});
}

/** The fields to empty. AWS keeps a field that the request only leaves out. */
function emptyFields(rule: Partial<MirrorRuleSettings>): TrafficMirrorFilterRuleField[] {
  const values = [
    [TrafficMirrorFilterRuleField.protocol, rule.protocol],
    [TrafficMirrorFilterRuleField.source_port_range, rule.sourcePortRange],
    [TrafficMirrorFilterRuleField.destination_port_range, rule.destinationPortRange],
    [TrafficMirrorFilterRuleField.description, rule.description],
  ] as const;
  return values.flatMap(([field, value]) => (value === null ? [field] : []));
}

/**
 * Ports without a protocol belong to the TCP or UDP that the dialog showed. The emulator would
 * save them on a rule that has another protocol by now.
 */
async function assertStillHasPorts(client: EC2Client, ruleId: string): Promise<void> {
  const output = await client.send(
    new DescribeTrafficMirrorFilterRulesCommand({ TrafficMirrorFilterRuleIds: [ruleId] }),
  );
  const rule = output.TrafficMirrorFilterRules?.[0];
  if (rule && !canHavePorts(rule.Protocol ?? null)) {
    throw changedSinceOpenedError(`The protocol of rule ${rule.RuleNumber}`);
  }
}

/** Changes the given settings of a rule. The ports go with a protocol that has none. */
export async function updateMirrorRule(
  client: EC2Client,
  ruleId: string,
  changes: Partial<MirrorRuleSettings>,
): Promise<void> {
  const setsPorts = Boolean(changes.sourcePortRange ?? changes.destinationPortRange);
  if (setsPorts && changes.protocol === undefined) await assertStillHasPorts(client, ruleId);
  const losesPorts = changes.protocol !== undefined && !canHavePorts(changes.protocol);
  const rule = losesPorts
    ? { ...changes, sourcePortRange: null, destinationPortRange: null }
    : changes;
  const removeFields = emptyFields(rule);
  await client.send(
    new ModifyTrafficMirrorFilterRuleCommand({
      TrafficMirrorFilterRuleId: ruleId,
      ...toRuleInput(rule),
      RemoveFields: removeFields.length > 0 ? removeFields : undefined,
    }),
  );
}

export async function deleteMirrorRule(client: EC2Client, ruleId: string): Promise<void> {
  await client.send(
    new DeleteTrafficMirrorFilterRuleCommand({ TrafficMirrorFilterRuleId: ruleId }),
  );
}

export async function setMirrorsAmazonDns(
  client: EC2Client,
  filterId: string,
  mirrorsAmazonDns: boolean,
): Promise<void> {
  const services = [TrafficMirrorNetworkService.amazon_dns];
  await client.send(
    new ModifyTrafficMirrorFilterNetworkServicesCommand({
      TrafficMirrorFilterId: filterId,
      ...(mirrorsAmazonDns
        ? { AddNetworkServices: services }
        : { RemoveNetworkServices: services }),
    }),
  );
}

export async function deleteTrafficMirrorFilter(
  client: EC2Client,
  filterId: string,
): Promise<void> {
  await client.send(new DeleteTrafficMirrorFilterCommand({ TrafficMirrorFilterId: filterId }));
}

/** Creates the filter with its rules, or nothing: a failure deletes the filter again. */
export async function createTrafficMirrorFilter(
  client: EC2Client,
  input: CreateTrafficMirrorFilterInput,
): Promise<TrafficMirrorFilterSummary> {
  const output = await client.send(
    new CreateTrafficMirrorFilterCommand({
      Description: input.description || undefined,
      TagSpecifications: nameTagSpecifications('traffic-mirror-filter', input.name, input.tags),
    }),
  );
  const filterId = output.TrafficMirrorFilter?.TrafficMirrorFilterId ?? '';
  try {
    if (input.mirrorsAmazonDns) await setMirrorsAmazonDns(client, filterId, true);
    for (const rule of input.inboundRules) {
      await createMirrorRule(client, filterId, 'ingress', rule);
    }
    for (const rule of input.outboundRules) {
      await createMirrorRule(client, filterId, 'egress', rule);
    }
  } catch (error) {
    // The first failure is what the user has to know
    await deleteTrafficMirrorFilter(client, filterId).catch(() => undefined);
    throw error;
  }
  return getTrafficMirrorFilter(client, filterId);
}
