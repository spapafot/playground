import type { SelectProps } from '@cloudscape-design/components/select';

import { EMPTY_VALUE } from '../../../config';
import type { ArchiveRuleCriterion, CriterionOperator, Finding } from './access-analyzer-api';

/** The analyzer types ListFindings answers for; the console's "external access" analysis. */
export const EXTERNAL_ACCESS_TYPES = ['ACCOUNT', 'ORGANIZATION'];

export function isExternalAccessAnalyzer(type: string): boolean {
  return EXTERNAL_ACCESS_TYPES.includes(type);
}

/** "External access", "Internal access" or "Unused access". */
export function formatAnalysisType(type: string): string {
  if (type.endsWith('UNUSED_ACCESS')) return 'Unused access';
  if (type.endsWith('INTERNAL_ACCESS')) return 'Internal access';
  return 'External access';
}

export function formatZoneOfTrust(type: string): string {
  return type.startsWith('ORGANIZATION') ? 'Current organization' : 'Current account';
}

export function formatAnalyzerStatus(status: string): string {
  const labels: Record<string, string> = {
    ACTIVE: 'Active',
    CREATING: 'Creating',
    DISABLED: 'Disabled',
    FAILED: 'Failed',
  };
  return labels[status] ?? status;
}

export const FINDING_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Active',
  ARCHIVED: 'Archived',
  RESOLVED: 'Resolved',
};

/** "AWS: 111122223333", one entry per principal type; "*" means everyone. */
export function formatPrincipal(principal: Record<string, string>): string {
  const entries = Object.entries(principal);
  if (entries.length === 0) return EMPTY_VALUE;
  return entries
    .map(([type, value]) => `${type}: ${value === '*' ? 'All principals (*)' : value}`)
    .join(', ');
}

export function formatCondition(condition: Record<string, string>): string {
  const entries = Object.entries(condition);
  if (entries.length === 0) return EMPTY_VALUE;
  return entries.map(([key, value]) => `${key}: ${value}`).join(', ');
}

export function formatSources(sources: string[]): string {
  const labels: Record<string, string> = {
    POLICY: 'Policy',
    BUCKET_ACL: 'Bucket ACL',
    S3_ACCESS_POINT: 'S3 access point',
    S3_ACCESS_POINT_ACCOUNT: 'S3 access point account',
  };
  return sources.length > 0
    ? sources.map((source) => labels[source] ?? source).join(', ')
    : EMPTY_VALUE;
}

export function formatActions(finding: Pick<Finding, 'actions'>): string {
  return finding.actions.length > 0 ? finding.actions.join(', ') : EMPTY_VALUE;
}

/** The finding properties an archive rule can match, with the console's names. */
export const CRITERION_PROPERTY_OPTIONS: SelectProps.Option[] = [
  { value: 'resourceType', label: 'Resource type' },
  { value: 'resource', label: 'Resource' },
  { value: 'resourceOwnerAccount', label: 'Resource owner account' },
  { value: 'isPublic', label: 'Public access' },
  { value: 'principal.AWS', label: 'AWS account' },
  { value: 'principal.Federated', label: 'Federated user' },
  { value: 'principal.CanonicalUser', label: 'Canonical user' },
  { value: 'error', label: 'Error' },
];

export const CRITERION_OPERATOR_OPTIONS: { value: CriterionOperator; label: string }[] = [
  { value: 'eq', label: 'equals' },
  { value: 'neq', label: 'does not equal' },
  { value: 'contains', label: 'contains' },
  { value: 'exists', label: 'exists' },
];

export function formatCriterionProperty(key: string): string {
  return CRITERION_PROPERTY_OPTIONS.find((option) => option.value === key)?.label ?? key;
}

/** "Resource type equals AWS::SQS::Queue", "Error exists: false". */
export function formatCriterion(criterion: ArchiveRuleCriterion): string {
  const property = formatCriterionProperty(criterion.key);
  const operator =
    CRITERION_OPERATOR_OPTIONS.find((option) => option.value === criterion.operator)?.label ??
    criterion.operator;
  if (criterion.operator === 'exists') {
    return `${property} ${operator}: ${criterion.values[0] ?? 'true'}`;
  }
  return `${property} ${operator} ${criterion.values.join(' or ')}`;
}
