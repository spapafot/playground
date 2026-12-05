import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../config';
import type { MemoryStrategyType, OAuthVendor, TokenVaultKeyType } from './identity-memory-types';

/** A status as the console shows it: the indicator type and its label. */
export interface StatusDisplay {
  type: StatusIndicatorProps.Type;
  label: string;
}

/** How often a page re-reads a resource while its status changes (the emulator takes seconds). */
export const TRANSITIONAL_REFRESH_MS = 2000;

const MINUTES_PER_HOUR = 60;

function padTwoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/** "+02:00", the offset the console prints in its "(UTC+02:00)" column headers. */
export function formatUtcOffset(date: Date = new Date()): string {
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes < 0 ? '-' : '+';
  const absoluteMinutes = Math.abs(offsetMinutes);
  const hours = padTwoDigits(Math.floor(absoluteMinutes / MINUTES_PER_HOUR));
  const minutes = padTwoDigits(absoluteMinutes % MINUTES_PER_HOUR);
  return `${sign}${hours}:${minutes}`;
}

/** "IN_PROGRESS" reads "In progress" when a status has no label of its own. */
function sentenceCase(value: string): string {
  const words = value.replace(/_/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function statusDisplay(
  status: string | null,
  known: Readonly<Record<string, StatusDisplay>>,
): StatusDisplay | null {
  if (!status) return null;
  return known[status] ?? { type: 'info', label: sentenceCase(status) };
}

const OAUTH_CLIENT_STATUSES: Record<string, StatusDisplay> = {
  READY: { type: 'success', label: 'Ready' },
  CREATING: { type: 'in-progress', label: 'Creating' },
  UPDATING: { type: 'in-progress', label: 'Updating' },
  DELETING: { type: 'in-progress', label: 'Deleting' },
  CREATE_FAILED: { type: 'error', label: 'Create failed' },
  UPDATE_FAILED: { type: 'error', label: 'Update failed' },
  DELETE_FAILED: { type: 'error', label: 'Delete failed' },
};

const MEMORY_STATUSES: Record<string, StatusDisplay> = {
  ACTIVE: { type: 'success', label: 'Active' },
  CREATING: { type: 'in-progress', label: 'Creating' },
  UPDATING: { type: 'in-progress', label: 'Updating' },
  DELETING: { type: 'in-progress', label: 'Deleting' },
  FAILED: { type: 'error', label: 'Failed' },
};

const BATCH_EVALUATION_STATUSES: Record<string, StatusDisplay> = {
  PENDING: { type: 'pending', label: 'Pending' },
  IN_PROGRESS: { type: 'in-progress', label: 'In progress' },
  COMPLETED: { type: 'success', label: 'Completed' },
  COMPLETED_WITH_ERRORS: { type: 'warning', label: 'Completed with errors' },
  FAILED: { type: 'error', label: 'Failed' },
  STOPPING: { type: 'in-progress', label: 'Stopping' },
  STOPPED: { type: 'stopped', label: 'Stopped' },
  DELETING: { type: 'in-progress', label: 'Deleting' },
};

const KNOWLEDGE_BASE_STATUSES: Record<string, StatusDisplay> = {
  ACTIVE: { type: 'success', label: 'Active' },
  CREATING: { type: 'in-progress', label: 'Creating' },
  UPDATING: { type: 'in-progress', label: 'Updating' },
  DELETING: { type: 'in-progress', label: 'Deleting' },
  FAILED: { type: 'error', label: 'Failed' },
  DELETE_UNSUCCESSFUL: { type: 'error', label: 'Delete unsuccessful' },
  UPDATE_UNSUCCESSFUL: { type: 'error', label: 'Update unsuccessful' },
};

const TRANSITIONAL_MEMORY_STATUSES = new Set(['CREATING', 'UPDATING', 'DELETING']);
const RUNNING_EVALUATION_STATUSES = new Set(['PENDING', 'IN_PROGRESS', 'STOPPING', 'DELETING']);
const STOPPABLE_EVALUATION_STATUSES = new Set(['PENDING', 'IN_PROGRESS']);

export const oauthClientStatus = (status: string | null) =>
  statusDisplay(status, OAUTH_CLIENT_STATUSES);
export const memoryStatus = (status: string | null) => statusDisplay(status, MEMORY_STATUSES);
export const batchEvaluationStatus = (status: string | null) =>
  statusDisplay(status, BATCH_EVALUATION_STATUSES);
export const knowledgeBaseStatus = (status: string | null) =>
  statusDisplay(status, KNOWLEDGE_BASE_STATUSES);

export function isMemoryChanging(status: string | null): boolean {
  return TRANSITIONAL_MEMORY_STATUSES.has(status ?? '');
}

export function isEvaluationRunning(status: string | null): boolean {
  return RUNNING_EVALUATION_STATUSES.has(status ?? '');
}

export function isEvaluationStoppable(status: string | null): boolean {
  return STOPPABLE_EVALUATION_STATUSES.has(status ?? '');
}

export const OAUTH_VENDOR_LABELS: Readonly<Record<OAuthVendor, string>> = {
  GoogleOauth2: 'Google',
  GithubOauth2: 'GitHub',
  SlackOauth2: 'Slack',
  SalesforceOauth2: 'Salesforce',
  MicrosoftOauth2: 'Microsoft',
  AtlassianOauth2: 'Atlassian',
  LinkedinOauth2: 'LinkedIn',
  CustomOauth2: 'Custom provider',
};

/** A vendor Playground does not create (OktaOauth2) reads "Okta". */
export function formatVendor(vendor: string | null): string {
  if (!vendor) return EMPTY_VALUE;
  return OAUTH_VENDOR_LABELS[vendor as OAuthVendor] ?? vendor.replace(/Oauth2$/, '');
}

export const KEY_TYPE_LABELS: Readonly<Record<TokenVaultKeyType, string>> = {
  ServiceManagedKey: 'AWS managed key',
  CustomerManagedKey: 'Customer managed key',
};

export function formatKeyType(keyType: string | null): string {
  if (!keyType) return EMPTY_VALUE;
  return KEY_TYPE_LABELS[keyType as TokenVaultKeyType] ?? keyType;
}

export const STRATEGY_TYPE_LABELS: Readonly<Record<MemoryStrategyType, string>> = {
  SEMANTIC: 'Semantic',
  SUMMARIZATION: 'Summarization',
  USER_PREFERENCE: 'User preferences',
};

export function formatStrategyType(type: string | null): string {
  if (!type) return EMPTY_VALUE;
  return STRATEGY_TYPE_LABELS[type as MemoryStrategyType] ?? sentenceCase(type);
}

export function formatList(values: readonly string[]): string {
  return values.length > 0 ? values.join(', ') : EMPTY_VALUE;
}

export function formatOptional(value: string | number | null | undefined): string {
  return value === null || value === undefined || value === '' ? EMPTY_VALUE : String(value);
}

const KNOWLEDGE_BASE_TYPES: Record<string, string> = {
  MANAGED: 'Managed',
  VECTOR: 'Vector store',
  KENDRA: 'Kendra GenAI index',
  SQL: 'Structured data store',
};

export function formatKnowledgeBaseType(type: string | null): string {
  if (!type) return EMPTY_VALUE;
  return KNOWLEDGE_BASE_TYPES[type] ?? sentenceCase(type);
}

/** One entry per non-empty line, trimmed; how the forms take lists. */
export function parseLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}
