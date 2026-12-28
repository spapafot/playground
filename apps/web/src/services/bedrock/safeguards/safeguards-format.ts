import { EMPTY_VALUE } from '../../../config';
import {
  DRAFT_VERSION,
  type FilterStrength,
  type GuardrailFindingPolicy,
  type HarmfulCategory,
  type SensitiveAction,
} from './safeguards-types';
import type { StatusDisplay } from '../bedrock-format';
export { formatUtcOffset } from '../bedrock-format';

export type { StatusDisplay };

/** How often a page re-reads a build while it runs. */
export const BUILD_REFRESH_MS = 2000;

export const HARMFUL_CATEGORIES: readonly HarmfulCategory[] = [
  'HATE',
  'INSULTS',
  'SEXUAL',
  'VIOLENCE',
  'MISCONDUCT',
];

export const FILTER_STRENGTHS: readonly FilterStrength[] = ['NONE', 'LOW', 'MEDIUM', 'HIGH'];

const CONTENT_FILTER_LABELS: Record<string, string> = {
  HATE: 'Hate',
  INSULTS: 'Insults',
  SEXUAL: 'Sexual',
  VIOLENCE: 'Violence',
  MISCONDUCT: 'Misconduct',
  PROMPT_ATTACK: 'Prompt attacks',
};

const STRENGTH_LABELS: Record<string, string> = {
  NONE: 'None',
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
};

/** The behaviours the PII and regex pickers offer, as the console names them. */
export const SENSITIVE_ACTIONS: readonly SensitiveAction[] = ['BLOCK', 'ANONYMIZE'];

const SENSITIVE_ACTION_LABELS: Record<string, string> = {
  BLOCK: 'Block',
  ANONYMIZE: 'Mask',
  NONE: 'Detect',
};

/** Every PII type CreateGuardrail takes, with a readable label (convention). */
export const PII_TYPES: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'ADDRESS', label: 'Address' },
  { value: 'AGE', label: 'Age' },
  { value: 'AWS_ACCESS_KEY', label: 'AWS access key' },
  { value: 'AWS_SECRET_KEY', label: 'AWS secret key' },
  { value: 'CA_HEALTH_NUMBER', label: 'CA health number' },
  { value: 'CA_SOCIAL_INSURANCE_NUMBER', label: 'CA social insurance number' },
  { value: 'CREDIT_DEBIT_CARD_CVV', label: 'Credit/debit card CVV' },
  { value: 'CREDIT_DEBIT_CARD_EXPIRY', label: 'Credit/debit card expiry' },
  { value: 'CREDIT_DEBIT_CARD_NUMBER', label: 'Credit/debit card number' },
  { value: 'DRIVER_ID', label: 'Driver ID' },
  { value: 'EMAIL', label: 'Email' },
  { value: 'INTERNATIONAL_BANK_ACCOUNT_NUMBER', label: 'International bank account number' },
  { value: 'IP_ADDRESS', label: 'IP address' },
  { value: 'LICENSE_PLATE', label: 'License plate' },
  { value: 'MAC_ADDRESS', label: 'MAC address' },
  { value: 'NAME', label: 'Name' },
  { value: 'PASSWORD', label: 'Password' },
  { value: 'PHONE', label: 'Phone' },
  { value: 'PIN', label: 'PIN' },
  { value: 'SWIFT_CODE', label: 'SWIFT code' },
  { value: 'UK_NATIONAL_HEALTH_SERVICE_NUMBER', label: 'UK National Health Service number' },
  { value: 'UK_NATIONAL_INSURANCE_NUMBER', label: 'UK National Insurance number' },
  { value: 'UK_UNIQUE_TAXPAYER_REFERENCE_NUMBER', label: 'UK Unique Taxpayer Reference number' },
  { value: 'URL', label: 'URL' },
  { value: 'USERNAME', label: 'Username' },
  { value: 'US_BANK_ACCOUNT_NUMBER', label: 'US bank account number' },
  { value: 'US_BANK_ROUTING_NUMBER', label: 'US bank routing number' },
  {
    value: 'US_INDIVIDUAL_TAX_IDENTIFICATION_NUMBER',
    label: 'US Individual Taxpayer Identification number',
  },
  { value: 'US_PASSPORT_NUMBER', label: 'US passport number' },
  { value: 'US_SOCIAL_SECURITY_NUMBER', label: 'US Social Security number' },
  { value: 'VEHICLE_IDENTIFICATION_NUMBER', label: 'Vehicle identification number' },
];

const PII_TYPE_LABELS = new Map(PII_TYPES.map((type) => [type.value, type.label]));

const FINDING_POLICY_LABELS: Record<GuardrailFindingPolicy, string> = {
  CONTENT: 'Content filters',
  TOPIC: 'Denied topics',
  WORD: 'Word filters',
  SENSITIVE_INFORMATION: 'Sensitive information filters',
  CONTEXTUAL_GROUNDING: 'Contextual grounding check',
  AUTOMATED_REASONING: 'Automated Reasoning check',
};

const FINDING_TYPE_LABELS: Record<string, string> = {
  CUSTOM_WORD: 'Custom word',
  PROFANITY: 'Profanity',
  REGEX: 'Regex pattern',
  DENY: 'Denied topic',
  GROUNDING: 'Grounding',
  RELEVANCE: 'Relevance',
};

const FINDING_ACTION_LABELS: Record<string, string> = {
  BLOCKED: 'Blocked',
  ANONYMIZED: 'Masked',
  NONE: 'None',
};

const GUARDRAIL_STATUSES: Record<string, StatusDisplay> = {
  READY: { label: 'Ready', type: 'success' },
  CREATING: { label: 'Creating', type: 'in-progress' },
  UPDATING: { label: 'Updating', type: 'in-progress' },
  VERSIONING: { label: 'Versioning', type: 'in-progress' },
  DELETING: { label: 'Deleting', type: 'in-progress' },
  FAILED: { label: 'Failed', type: 'error' },
};

const BUILD_STATUSES: Record<string, StatusDisplay> = {
  SCHEDULED: { label: 'Scheduled', type: 'pending' },
  PREPROCESSING: { label: 'Preprocessing', type: 'in-progress' },
  BUILDING: { label: 'Building', type: 'in-progress' },
  TESTING: { label: 'Testing', type: 'in-progress' },
  COMPLETED: { label: 'Completed', type: 'success' },
  FAILED: { label: 'Failed', type: 'error' },
  CANCEL_REQUESTED: { label: 'Cancel requested', type: 'in-progress' },
  CANCELLED: { label: 'Cancelled', type: 'stopped' },
};

const RUNNING_BUILD_STATUSES = new Set([
  'SCHEDULED',
  'PREPROCESSING',
  'BUILDING',
  'TESTING',
  'CANCEL_REQUESTED',
]);
const CANCELLABLE_BUILD_STATUSES = new Set(['SCHEDULED', 'PREPROCESSING', 'BUILDING', 'TESTING']);

const BUILD_TYPE_LABELS: Record<string, string> = {
  INGEST_CONTENT: 'Ingest content',
  IMPORT_POLICY: 'Policy import',
  REFINE_POLICY: 'Refine policy',
  ITERATIVELY_REFINE_POLICY: 'Iteratively refine policy',
  GENERATE_FIDELITY_REPORT: 'Generate fidelity report',
  GENERATE_POLICY_SCENARIOS: 'Generate policy scenarios',
  RESOLVE_POLICY_AMBIGUITIES: 'Resolve policy ambiguities',
};

/** What a policy test expects and gets, as the AWS docs write the results. */
const TEST_RESULT_LABELS: Record<string, string> = {
  VALID: 'Valid',
  INVALID: 'Invalid',
  SATISFIABLE: 'Satisfiable',
  IMPOSSIBLE: 'Impossible',
  TRANSLATION_AMBIGUOUS: 'Translation ambiguous',
  TOO_COMPLEX: 'Too complex',
  NO_TRANSLATION: 'No translation',
};

/** "SOME_VALUE" as "Some value", for values without a label. */
export function sentenceCase(value: string): string {
  const words = value.toLowerCase().replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function labelOf(labels: Record<string, string>, value: string): string {
  if (!value) return EMPTY_VALUE;
  return labels[value] ?? sentenceCase(value);
}

export function contentFilterLabel(type: string): string {
  return labelOf(CONTENT_FILTER_LABELS, type);
}

export function strengthLabel(strength: string): string {
  return labelOf(STRENGTH_LABELS, strength);
}

export function sensitiveActionLabel(action: string): string {
  return labelOf(SENSITIVE_ACTION_LABELS, action);
}

export function piiTypeLabel(type: string): string {
  return PII_TYPE_LABELS.get(type) ?? labelOf({}, type);
}

export function findingPolicyLabel(policy: GuardrailFindingPolicy): string {
  return FINDING_POLICY_LABELS[policy];
}

/** The finding's type: a PII type, a filter category, "Custom word", ... */
export function findingTypeLabel(policy: GuardrailFindingPolicy, type: string): string {
  if (policy === 'CONTENT') return contentFilterLabel(type);
  if (policy === 'SENSITIVE_INFORMATION' && PII_TYPE_LABELS.has(type)) return piiTypeLabel(type);
  return labelOf(FINDING_TYPE_LABELS, type);
}

export function findingActionLabel(action: string): string {
  return labelOf(FINDING_ACTION_LABELS, action);
}

function lookUpStatus(statuses: Record<string, StatusDisplay>, status: string): StatusDisplay {
  return statuses[status] ?? { label: status ? sentenceCase(status) : EMPTY_VALUE, type: 'info' };
}

export function guardrailStatus(status: string): StatusDisplay {
  return lookUpStatus(GUARDRAIL_STATUSES, status);
}

export function buildStatus(status: string): StatusDisplay {
  return lookUpStatus(BUILD_STATUSES, status);
}

export function isBuildRunning(status: string): boolean {
  return RUNNING_BUILD_STATUSES.has(status);
}

export function canCancelBuild(status: string): boolean {
  return CANCELLABLE_BUILD_STATUSES.has(status);
}

export function buildTypeLabel(type: string): string {
  return labelOf(BUILD_TYPE_LABELS, type);
}

export function testResultLabel(result: string): string {
  return labelOf(TEST_RESULT_LABELS, result);
}

/** "Working draft" or "Version <n>". */
export function versionLabel(version: string): string {
  return version === DRAFT_VERSION ? 'Working draft' : `Version ${version}`;
}

/** A threshold or score with up to two decimals, "-" when missing. */
export function formatScore(value: number | null | undefined): string {
  if (value === null || value === undefined) return EMPTY_VALUE;
  return String(Math.round(value * 100) / 100);
}

/** The policy id and version an Automated Reasoning policy ARN names (no version is DRAFT). */
export function parsePolicyArn(arn: string): { policyId: string; version: string } {
  const resource = arn.slice(arn.lastIndexOf('/') + 1);
  const [policyId = '', version] = resource.split(':');
  return { policyId, version: version ?? DRAFT_VERSION };
}
