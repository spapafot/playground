import { request } from '../../../api/client';
import type { TagsChange } from '../iam-types';

export type ExternalAccessType = 'ACCOUNT' | 'ORGANIZATION';
export type FindingStatus = 'ACTIVE' | 'ARCHIVED' | 'RESOLVED';
export type CriterionOperator = 'eq' | 'neq' | 'contains' | 'exists';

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
  principal: Record<string, string>;
  actions: string[];
  condition: Record<string, string>;
  isPublic: boolean;
  sources: string[];
  status: FindingStatus;
  error: string | null;
  createdAt: string | null;
  analyzedAt: string | null;
  updatedAt: string | null;
}

export interface ArchiveRuleCriterion {
  key: string;
  operator: CriterionOperator;
  values: string[];
}

export interface ArchiveRule {
  ruleName: string;
  criteria: ArchiveRuleCriterion[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CreateAnalyzerInput {
  name: string;
  type: ExternalAccessType;
  tags: Record<string, string>;
}

export interface ArchiveRuleInput {
  criteria: ArchiveRuleCriterion[];
  /** Archives the active findings the rule matches once it is saved. */
  archiveActiveFindings: boolean;
}

export interface ArchiveRuleEdit extends ArchiveRuleInput {
  /** The criteria that the page was opened with. */
  loaded: Pick<ArchiveRule, 'criteria'>;
}

const ANALYZERS_PATH = '/iam/access-analyzer/analyzers';

function analyzerPath(name: string): string {
  return `${ANALYZERS_PATH}/${encodeURIComponent(name)}`;
}

function rulePath(analyzerName: string, ruleName: string): string {
  return `${analyzerPath(analyzerName)}/archive-rules/${encodeURIComponent(ruleName)}`;
}

export const accessAnalyzerApi = {
  listAnalyzers: async (): Promise<Analyzer[]> =>
    (await request<{ analyzers: Analyzer[] }>(ANALYZERS_PATH)).analyzers,
  getAnalyzer: async (name: string): Promise<Analyzer> =>
    (await request<{ analyzer: Analyzer }>(analyzerPath(name))).analyzer,
  createAnalyzer: async (input: CreateAnalyzerInput): Promise<Analyzer> =>
    (await request<{ analyzer: Analyzer }>(ANALYZERS_PATH, { method: 'POST', body: input }))
      .analyzer,
  deleteAnalyzer: (name: string): Promise<void> =>
    request<void>(analyzerPath(name), { method: 'DELETE' }),
  setAnalyzerTags: (name: string, change: TagsChange): Promise<void> =>
    request<void>(`${analyzerPath(name)}/tags`, { method: 'PUT', body: change }),
  listFindings: async (analyzerName: string, status?: FindingStatus): Promise<Finding[]> =>
    (
      await request<{ findings: Finding[] }>(
        `${analyzerPath(analyzerName)}/findings${status ? `?status=${status}` : ''}`,
      )
    ).findings,
  getFinding: async (analyzerName: string, findingId: string): Promise<Finding> =>
    (
      await request<{ finding: Finding }>(
        `${analyzerPath(analyzerName)}/findings/${encodeURIComponent(findingId)}`,
      )
    ).finding,
  rescanFinding: (analyzerName: string, findingId: string): Promise<void> =>
    request<void>(
      `${analyzerPath(analyzerName)}/findings/${encodeURIComponent(findingId)}/rescan`,
      { method: 'POST' },
    ),
  listArchiveRules: async (analyzerName: string): Promise<ArchiveRule[]> =>
    (await request<{ archiveRules: ArchiveRule[] }>(`${analyzerPath(analyzerName)}/archive-rules`))
      .archiveRules,
  getArchiveRule: async (analyzerName: string, ruleName: string): Promise<ArchiveRule> =>
    (await request<{ archiveRule: ArchiveRule }>(rulePath(analyzerName, ruleName))).archiveRule,
  createArchiveRule: async (
    analyzerName: string,
    input: ArchiveRuleInput & { ruleName: string },
  ): Promise<ArchiveRule> =>
    (
      await request<{ archiveRule: ArchiveRule }>(`${analyzerPath(analyzerName)}/archive-rules`, {
        method: 'POST',
        body: input,
      })
    ).archiveRule,
  updateArchiveRule: (
    analyzerName: string,
    ruleName: string,
    edit: ArchiveRuleEdit,
  ): Promise<void> =>
    request<void>(rulePath(analyzerName, ruleName), { method: 'PUT', body: edit }),
  deleteArchiveRule: (analyzerName: string, ruleName: string): Promise<void> =>
    request<void>(rulePath(analyzerName, ruleName), { method: 'DELETE' }),
  /** Archives the analyzer's active findings that match the rule. */
  applyArchiveRule: (analyzerName: string, ruleName: string): Promise<void> =>
    request<void>(`${rulePath(analyzerName, ruleName)}/apply`, { method: 'POST' }),
};
