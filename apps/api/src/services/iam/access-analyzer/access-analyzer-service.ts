import {
  type AnalyzerSummary,
  ApplyArchiveRuleCommand,
  type ArchiveRuleSummary,
  CreateArchiveRuleCommand,
  type Criterion,
  DeleteArchiveRuleCommand,
  type Finding as SdkFinding,
  type FindingSummary,
  GetAnalyzerCommand,
  GetArchiveRuleCommand,
  GetFindingCommand,
  ListArchiveRulesCommand,
  ListFindingsCommand,
  StartResourceScanCommand,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateArchiveRuleCommand,
} from '@aws-sdk/client-accessanalyzer';
import { createAnalyzer, deleteAnalyzer, listAnalyzers } from '../../shared/access-analyzer.js';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { withReportedRollback } from '../../shared/reported-rollback.js';
import { saveTags, type TagsChange } from '../../shared/save-tags.js';
import { expectEntity } from '../iam-common.js';
import type { IamContext } from '../iam-context.js';

type AnalyzerClients = Pick<IamContext, 'accessAnalyzer'>;

/** The analyzer types whose findings ListFindings returns: external access ones. */
export const EXTERNAL_ACCESS_TYPES = ['ACCOUNT', 'ORGANIZATION'] as const;
export type ExternalAccessType = (typeof EXTERNAL_ACCESS_TYPES)[number];
export const FINDING_STATUSES = ['ACTIVE', 'ARCHIVED', 'RESOLVED'] as const;
export const CRITERION_OPERATORS = ['eq', 'neq', 'contains', 'exists'] as const;
export type CriterionOperator = (typeof CRITERION_OPERATORS)[number];

export interface Analyzer {
  name: string;
  arn: string;
  /** ACCOUNT, ORGANIZATION, ACCOUNT_INTERNAL_ACCESS, ACCOUNT_UNUSED_ACCESS and so on. */
  type: string;
  status: string;
  createdAt: string | null;
  lastResourceAnalyzed: string | null;
  lastResourceAnalyzedAt: string | null;
  tags: Record<string, string>;
}

export interface Finding {
  id: string;
  resource: string;
  resourceType: string;
  resourceOwnerAccount: string;
  /** For example { AWS: '111122223333' } or { AWS: '*' }. */
  principal: Record<string, string>;
  actions: string[];
  condition: Record<string, string>;
  isPublic: boolean;
  /** POLICY, BUCKET_ACL, S3_ACCESS_POINT and so on. */
  sources: string[];
  status: string;
  error: string | null;
  createdAt: string | null;
  analyzedAt: string | null;
  updatedAt: string | null;
}

/** One line of an archive rule: a finding property, an operator and its values. */
export interface ArchiveRuleCriterion {
  key: string;
  operator: CriterionOperator;
  /** Empty for "exists", which takes "true" or "false" in the first value. */
  values: string[];
}

export interface ArchiveRule {
  ruleName: string;
  criteria: ArchiveRuleCriterion[];
  createdAt: string | null;
  updatedAt: string | null;
}

function toIso(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

function toAnalyzer(analyzer: AnalyzerSummary): Analyzer {
  return {
    name: analyzer.name ?? '',
    arn: analyzer.arn ?? '',
    type: analyzer.type ?? '',
    status: analyzer.status ?? '',
    createdAt: toIso(analyzer.createdAt),
    lastResourceAnalyzed: analyzer.lastResourceAnalyzed ?? null,
    lastResourceAnalyzedAt: toIso(analyzer.lastResourceAnalyzedAt),
    tags: analyzer.tags ?? {},
  };
}

function toFinding(finding: FindingSummary | SdkFinding): Finding {
  return {
    id: finding.id ?? '',
    resource: finding.resource ?? '',
    resourceType: finding.resourceType ?? '',
    resourceOwnerAccount: finding.resourceOwnerAccount ?? '',
    principal: finding.principal ?? {},
    actions: finding.action ?? [],
    condition: finding.condition ?? {},
    isPublic: finding.isPublic ?? false,
    sources: (finding.sources ?? []).map((source) => source.type ?? ''),
    status: finding.status ?? '',
    error: finding.error ?? null,
    createdAt: toIso(finding.createdAt),
    analyzedAt: toIso(finding.analyzedAt),
    updatedAt: toIso(finding.updatedAt),
  };
}

function toCriterion(criterion: ArchiveRuleCriterion): Criterion {
  if (criterion.operator === 'exists') return { exists: criterion.values[0] !== 'false' };
  return { [criterion.operator]: criterion.values };
}

export function toFilter(criteria: ArchiveRuleCriterion[]): Record<string, Criterion> {
  const filter: Record<string, Criterion> = {};
  for (const criterion of criteria) {
    filter[criterion.key] = { ...filter[criterion.key], ...toCriterion(criterion) };
  }
  return filter;
}

function toCriteria(filter: Record<string, Criterion> | undefined): ArchiveRuleCriterion[] {
  return Object.entries(filter ?? {}).flatMap(([key, criterion]) =>
    CRITERION_OPERATORS.filter((operator) => criterion[operator] !== undefined).map((operator) => ({
      key,
      operator,
      values: operator === 'exists' ? [String(criterion.exists)] : (criterion[operator] ?? []),
    })),
  );
}

/** A filter has no order, so two reads of the same one can differ in it. */
function inKeyOrder(criteria: ArchiveRuleCriterion[]): ArchiveRuleCriterion[] {
  return criteria.toSorted((first, second) => first.key.localeCompare(second.key));
}

function toArchiveRule(rule: ArchiveRuleSummary): ArchiveRule {
  return {
    ruleName: rule.ruleName ?? '',
    criteria: toCriteria(rule.filter),
    createdAt: toIso(rule.createdAt),
    updatedAt: toIso(rule.updatedAt),
  };
}

// Analyzers

export async function listAccountAnalyzers(context: AnalyzerClients): Promise<Analyzer[]> {
  return (await listAnalyzers(context.accessAnalyzer())).map(toAnalyzer);
}

export async function getAnalyzer(context: AnalyzerClients, name: string): Promise<Analyzer> {
  const response = await context
    .accessAnalyzer()
    .send(new GetAnalyzerCommand({ analyzerName: name }));
  return toAnalyzer(expectEntity(response.analyzer, 'analyzer'));
}

export async function createExternalAccessAnalyzer(
  context: AnalyzerClients,
  input: { name: string; type: ExternalAccessType; tags: Record<string, string> },
): Promise<Analyzer> {
  await createAnalyzer(context.accessAnalyzer(), {
    analyzerName: input.name,
    type: input.type,
    tags: Object.keys(input.tags).length > 0 ? input.tags : undefined,
  });
  return getAnalyzer(context, input.name);
}

export async function deleteAccountAnalyzer(context: AnalyzerClients, name: string): Promise<void> {
  await deleteAnalyzer(context.accessAnalyzer(), name);
}

export async function setAnalyzerTags(
  context: AnalyzerClients,
  name: string,
  change: TagsChange,
): Promise<void> {
  const { arn: resourceArn, tags: current } = await getAnalyzer(context, name);
  const client = context.accessAnalyzer();
  await saveTags(current, change, {
    remove: (tagKeys) => client.send(new UntagResourceCommand({ resourceArn, tagKeys })),
    set: (tags) => client.send(new TagResourceCommand({ resourceArn, tags })),
  });
}

// Findings

export async function listFindings(
  context: AnalyzerClients,
  analyzerName: string,
  status: (typeof FINDING_STATUSES)[number] | undefined,
): Promise<Finding[]> {
  const { arn } = await getAnalyzer(context, analyzerName);
  const findings: Finding[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context.accessAnalyzer().send(
      new ListFindingsCommand({
        analyzerArn: arn,
        filter: status ? { status: { eq: [status] } } : undefined,
        nextToken,
      }),
    );
    findings.push(...(page.findings ?? []).map(toFinding));
    nextToken = page.nextToken;
  } while (nextToken);
  return findings;
}

export async function getFinding(
  context: AnalyzerClients,
  analyzerName: string,
  findingId: string,
): Promise<Finding> {
  const { arn } = await getAnalyzer(context, analyzerName);
  const response = await context
    .accessAnalyzer()
    .send(new GetFindingCommand({ analyzerArn: arn, id: findingId }));
  return toFinding(expectEntity(response.finding, 'finding'));
}

/** Analyzes the finding's resource again, so a changed policy updates or resolves it. */
export async function rescanFinding(
  context: AnalyzerClients,
  analyzerName: string,
  findingId: string,
): Promise<void> {
  const { arn } = await getAnalyzer(context, analyzerName);
  const response = await context
    .accessAnalyzer()
    .send(new GetFindingCommand({ analyzerArn: arn, id: findingId }));
  const finding = toFinding(expectEntity(response.finding, 'finding'));
  await context
    .accessAnalyzer()
    .send(new StartResourceScanCommand({ analyzerArn: arn, resourceArn: finding.resource }));
}

// Archive rules

export async function listArchiveRules(
  context: AnalyzerClients,
  analyzerName: string,
): Promise<ArchiveRule[]> {
  const rules: ArchiveRule[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context
      .accessAnalyzer()
      .send(new ListArchiveRulesCommand({ analyzerName, nextToken }));
    rules.push(...(page.archiveRules ?? []).map(toArchiveRule));
    nextToken = page.nextToken;
  } while (nextToken);
  return rules;
}

async function getSdkArchiveRule(
  context: AnalyzerClients,
  analyzerName: string,
  ruleName: string,
): Promise<ArchiveRuleSummary> {
  const response = await context
    .accessAnalyzer()
    .send(new GetArchiveRuleCommand({ analyzerName, ruleName }));
  return expectEntity(response.archiveRule, 'archive rule');
}

export async function getArchiveRule(
  context: AnalyzerClients,
  analyzerName: string,
  ruleName: string,
): Promise<ArchiveRule> {
  return toArchiveRule(await getSdkArchiveRule(context, analyzerName, ruleName));
}

/** Archives the analyzer's active findings that match the rule. */
export async function applyArchiveRule(
  context: AnalyzerClients,
  analyzerName: string,
  ruleName: string,
): Promise<void> {
  const { arn } = await getAnalyzer(context, analyzerName);
  await context.accessAnalyzer().send(new ApplyArchiveRuleCommand({ analyzerArn: arn, ruleName }));
}

export async function createArchiveRule(
  context: AnalyzerClients,
  analyzerName: string,
  input: { ruleName: string; criteria: ArchiveRuleCriterion[]; archiveActiveFindings: boolean },
): Promise<ArchiveRule> {
  await context.accessAnalyzer().send(
    new CreateArchiveRuleCommand({
      analyzerName,
      ruleName: input.ruleName,
      filter: toFilter(input.criteria),
    }),
  );
  // "Create and archive active findings" applies the rule once to the existing findings
  if (input.archiveActiveFindings) {
    try {
      await applyArchiveRule(context, analyzerName, input.ruleName);
    } catch (error) {
      await deleteArchiveRule(context, analyzerName, input.ruleName).catch(() => undefined);
      throw error;
    }
  }
  return getArchiveRule(context, analyzerName, input.ruleName);
}

/**
 * UpdateArchiveRule replaces all criteria, so a save from other ones than `loaded` is refused. The
 * rule gets its old criteria back when it can't be applied to the active findings.
 */
export async function updateArchiveRule(
  context: AnalyzerClients,
  analyzerName: string,
  ruleName: string,
  input: { criteria: ArchiveRuleCriterion[]; archiveActiveFindings: boolean },
  loaded?: { criteria: ArchiveRuleCriterion[] },
): Promise<void> {
  const current = await getSdkArchiveRule(context, analyzerName, ruleName);
  assertLoadedState(
    `The archive rule ${ruleName}`,
    loaded && inKeyOrder(loaded.criteria),
    inKeyOrder(toArchiveRule(current).criteria),
  );
  const setFilter = (filter: Record<string, Criterion>) =>
    context.accessAnalyzer().send(new UpdateArchiveRuleCommand({ analyzerName, ruleName, filter }));
  await withReportedRollback(
    `The archive rule ${ruleName} was saved with the new criteria.`,
    async (onFailure) => {
      await setFilter(toFilter(input.criteria));
      onFailure(() => setFilter(current.filter ?? {}));
      if (input.archiveActiveFindings) await applyArchiveRule(context, analyzerName, ruleName);
    },
  );
}

export async function deleteArchiveRule(
  context: AnalyzerClients,
  analyzerName: string,
  ruleName: string,
): Promise<void> {
  await context.accessAnalyzer().send(new DeleteArchiveRuleCommand({ analyzerName, ruleName }));
}
