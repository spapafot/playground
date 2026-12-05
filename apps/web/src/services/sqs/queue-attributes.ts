import { EMPTY_VALUE } from '../../config';

const JSON_INDENT_SPACES = 2;

export interface RedrivePolicy {
  deadLetterTargetArn: string | null;
  maxReceiveCount: string | null;
}

function parseJsonObject(text: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function toDisplayString(value: unknown): string | null {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : null;
}

/** Reads the RedrivePolicy attribute, which SQS returns as a JSON string. */
export function parseRedrivePolicy(attribute: string | undefined): RedrivePolicy | null {
  if (!attribute) {
    return null;
  }
  const policy = parseJsonObject(attribute);
  if (!policy) {
    return null;
  }
  return {
    deadLetterTargetArn: toDisplayString(policy.deadLetterTargetArn),
    maxReceiveCount: toDisplayString(policy.maxReceiveCount),
  };
}

/** Returns the text unchanged when it is not valid JSON, so a broken policy is still visible. */
export function prettyPrintJson(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, JSON_INDENT_SPACES);
  } catch {
    return text;
  }
}

const DEDUPLICATION_SCOPE_LABELS: Record<string, string> = {
  queue: 'Queue',
  messageGroup: 'Message group',
};

const FIFO_THROUGHPUT_LIMIT_LABELS: Record<string, string> = {
  perQueue: 'Per queue',
  perMessageGroupId: 'Per message group ID',
};

const REDRIVE_PERMISSION_LABELS: Record<string, string> = {
  allowAll: 'Allow all',
  byQueue: 'By queue',
  denyAll: 'Deny all',
};

/** Shows the console's label for a known value and the raw value for anything else. */
function labelOrRawValue(labels: Record<string, string>, attribute: string | undefined): string {
  return attribute ? (labels[attribute] ?? attribute) : EMPTY_VALUE;
}

export function formatDeduplicationScope(attribute: string | undefined): string {
  return labelOrRawValue(DEDUPLICATION_SCOPE_LABELS, attribute);
}

export function formatFifoThroughputLimit(attribute: string | undefined): string {
  return labelOrRawValue(FIFO_THROUGHPUT_LIMIT_LABELS, attribute);
}

/** High throughput mode is the combination of per-group deduplication and throughput. */
export function formatHighThroughputFifo(queue: {
  type: string;
  attributes: Record<string, string>;
}): string {
  if (queue.type !== 'FIFO') {
    return EMPTY_VALUE;
  }
  const { DeduplicationScope: scope, FifoThroughputLimit: limit } = queue.attributes;
  return scope === 'messageGroup' && limit === 'perMessageGroupId' ? 'Enabled' : 'Disabled';
}

export function formatRedriveAllowPolicy(attribute: string | undefined): string {
  const policy = attribute ? parseJsonObject(attribute) : null;
  const permission = policy?.redrivePermission;
  if (typeof permission !== 'string') {
    return EMPTY_VALUE;
  }
  return labelOrRawValue(REDRIVE_PERMISSION_LABELS, permission);
}
