import { isSameValue } from '../../../utils/changed-fields';
import type { FieldTexts } from '../../../utils/edited-form';
import { findHeaderNameError } from '../waf-fields';
import type { Logging, LoggingEdit, LoggingState, WafJson } from '../waf-types';

export type DestinationType = 'logGroup' | 'bucket' | 'stream';
export type LogBehavior = 'KEEP' | 'DROP';
export type FilterRequirement = 'MEETS_ANY' | 'MEETS_ALL';

/** WAF sends its logs only to resources whose name begins with this. */
export const LOG_NAME_PREFIX = 'aws-waf-logs-';

export const DESTINATION_TYPE_LABELS: Readonly<Record<DestinationType, string>> = {
  logGroup: 'Amazon CloudWatch Logs',
  stream: 'Amazon Data Firehose',
  bucket: 'Amazon S3',
};
export const BEHAVIOR_LABELS: Readonly<Record<LogBehavior, string>> = {
  KEEP: 'Keep in logs',
  DROP: 'Drop from logs',
};
export const REQUIREMENT_LABELS: Readonly<Record<FilterRequirement, string>> = {
  MEETS_ANY: 'Match at least one of the filter conditions',
  MEETS_ALL: 'Match all of the filter conditions',
};
export const LOGGED_ACTION_LABELS: Readonly<Record<string, string>> = {
  ALLOW: 'Allow',
  BLOCK: 'Block',
  COUNT: 'Count',
  CAPTCHA: 'CAPTCHA',
  CHALLENGE: 'Challenge',
  EXCLUDED_AS_COUNT: 'Excluded as count',
};

export interface ConditionDraft {
  /** "other" is one that this form doesn't know. It stays as it is. */
  type: 'action' | 'label' | 'other';
  value: string;
  stored: WafJson;
}

export interface FilterDraft {
  behavior: LogBehavior;
  requirement: FilterRequirement;
  conditions: ConditionDraft[];
  /** The filter as it is stored, for the members that the form doesn't know. */
  stored: WafJson;
}

/** The fields of the panel "Configure logging destination". */
export interface LoggingDraft {
  destinationType: DestinationType;
  destinationArn: string;
  redactsMethod: boolean;
  redactsUriPath: boolean;
  redactsQueryString: boolean;
  redactedHeaders: string[];
  filters: FilterDraft[];
  defaultBehavior: LogBehavior;
}

interface StoredFilter extends WafJson {
  Behavior?: LogBehavior;
  Requirement?: FilterRequirement;
  Conditions?: StoredCondition[];
}

interface StoredCondition extends WafJson {
  ActionCondition?: { Action?: string };
  LabelNameCondition?: { LabelName?: string };
}

const LABEL_NAME_PATTERN = /^[\w:-]{1,1024}$/;

export const NEW_CONDITION: ConditionDraft = { type: 'action', value: 'BLOCK', stored: {} };
export const NEW_FILTER: FilterDraft = {
  behavior: 'KEEP',
  requirement: 'MEETS_ANY',
  conditions: [NEW_CONDITION],
  stored: {},
};

export function destinationTypeOf(arn: string): DestinationType {
  const service = arn.split(':')[2];
  if (service === 's3') return 'bucket';
  return service === 'firehose' ? 'stream' : 'logGroup';
}

/** The name of a log group, bucket or stream. */
export function destinationNameOf(arn: string): string {
  return arn
    .replace(/^arn:[^:]*:[^:]*:[^:]*:[^:]*:(log-group:|deliverystream\/)?/, '')
    .replace(/:\*$/, '');
}

function toConditionDraft(stored: StoredCondition): ConditionDraft {
  const { ActionCondition: action, LabelNameCondition: label } = stored;
  if (action?.Action) return { type: 'action', value: action.Action, stored };
  if (label?.LabelName) return { type: 'label', value: label.LabelName, stored };
  return { type: 'other', value: JSON.stringify(stored), stored };
}

function toCondition({ type, value, stored }: ConditionDraft): WafJson {
  if (type === 'action') return { ActionCondition: { Action: value } };
  if (type === 'label') return { LabelNameCondition: { LabelName: value.trim() } };
  return stored;
}

function toFilterDraft(stored: StoredFilter): FilterDraft {
  return {
    behavior: stored.Behavior ?? 'KEEP',
    requirement: stored.Requirement ?? 'MEETS_ANY',
    conditions: (stored.Conditions ?? []).map(toConditionDraft),
    stored,
  };
}

const headerNameOf = (field: WafJson): string | undefined =>
  (field.SingleHeader as { Name?: string } | undefined)?.Name;

export function toLoggingDraft({ logging }: LoggingState): LoggingDraft {
  const { destinationArn = '', redactedFields = [], filter } = logging ?? {};
  const redacts = (name: string) => redactedFields.some((field) => name in field);
  return {
    destinationType: destinationTypeOf(destinationArn),
    destinationArn,
    redactsMethod: redacts('Method'),
    redactsUriPath: redacts('UriPath'),
    redactsQueryString: redacts('QueryString'),
    redactedHeaders: redactedFields.map(headerNameOf).filter((name) => name !== undefined),
    filters: ((filter?.Filters as StoredFilter[] | undefined) ?? []).map(toFilterDraft),
    defaultBehavior: (filter?.DefaultBehavior as LogBehavior | undefined) ?? 'KEEP',
  };
}

/** The settings that the fields stand for, on top of what is stored. */
function toLogging(draft: LoggingDraft, stored: Logging | null): Logging {
  const KNOWN_FIELDS = ['Method', 'UriPath', 'QueryString', 'SingleHeader'];
  const otherFields = (stored?.redactedFields ?? []).filter(
    (field) => !KNOWN_FIELDS.some((name) => name in field),
  );
  return {
    destinationArn: draft.destinationArn,
    redactedFields: [
      ...(draft.redactsMethod ? [{ Method: {} }] : []),
      ...(draft.redactsUriPath ? [{ UriPath: {} }] : []),
      ...(draft.redactsQueryString ? [{ QueryString: {} }] : []),
      ...draft.redactedHeaders.map((name) => ({ SingleHeader: { Name: name.trim() } })),
      ...otherFields,
    ],
    filter:
      draft.filters.length > 0
        ? {
            ...stored?.filter,
            DefaultBehavior: draft.defaultBehavior,
            Filters: draft.filters.map((filter) => ({
              ...filter.stored,
              Behavior: filter.behavior,
              Requirement: filter.requirement,
              Conditions: filter.conditions.map(toCondition),
            })),
          }
        : null,
  };
}

/** Only the settings that the user changed, or all of them to turn logging on. */
export function toLoggingEdit(
  { logging }: LoggingState,
  opened: LoggingDraft,
  values: LoggingDraft,
): LoggingEdit {
  const edited = toLogging(values, logging);
  if (!logging) return { settings: edited, loaded: null };
  const before = toLogging(opened, logging);
  const names = (Object.keys(edited) as (keyof Logging)[]).filter(
    (name) => !isSameValue(before[name], edited[name]),
  );
  return {
    settings: Object.fromEntries(names.map((name) => [name, edited[name]])),
    loaded: logging,
  };
}

export interface FilterErrors {
  /** Of the filter as a whole. */
  conditions?: string;
  /** By the position of the condition. */
  values: (string | undefined)[];
}

export interface LoggingErrors {
  destinationArn?: string;
  /** By the position of the header. */
  redactedHeaders?: (string | undefined)[];
  filters?: FilterErrors[];
}

const MISSING_DESTINATION: Readonly<Record<DestinationType, string>> = {
  logGroup: 'Choose a log group.',
  bucket: 'Choose a bucket.',
  stream: 'Choose a stream.',
};

function findFilterErrors({ conditions }: FilterDraft): FilterErrors {
  return {
    conditions: conditions.length > 0 ? undefined : 'Add at least one condition.',
    values: conditions.map(({ type, value }) =>
      type !== 'label' || LABEL_NAME_PATTERN.test(value.trim())
        ? undefined
        : 'Enter the full name of a label, such as awswaf:managed:aws:core-rule-set:NoUserAgent_Header.',
    ),
  };
}

export function findLoggingErrors(draft: LoggingDraft): LoggingErrors {
  return {
    destinationArn: draft.destinationArn ? undefined : MISSING_DESTINATION[draft.destinationType],
    redactedHeaders: draft.redactedHeaders.map(findHeaderNameError),
    filters: draft.filters.map(findFilterErrors),
  };
}

export function hasLoggingErrors({
  destinationArn,
  redactedHeaders = [],
  filters = [],
}: LoggingErrors): boolean {
  return (
    destinationArn !== undefined ||
    redactedHeaders.some(Boolean) ||
    filters.some(({ conditions, values }) => conditions !== undefined || values.some(Boolean))
  );
}

function describeCondition({ type, value }: ConditionDraft): string {
  if (type === 'action') return `action ${LOGGED_ACTION_LABELS[value] ?? value}`;
  return type === 'label' ? `label ${value}` : value;
}

/** For example "Keep in logs: action Block or label shop:risky". */
export function describeFilter({ behavior, requirement, conditions }: FilterDraft): string {
  const conjunction = requirement === 'MEETS_ALL' ? ' and ' : ' or ';
  return `${BEHAVIOR_LABELS[behavior]}: ${conditions.map(describeCondition).join(conjunction)}`;
}

export function describeRedactedFields(draft: LoggingDraft): string {
  return [
    draft.redactsMethod && 'HTTP method',
    draft.redactsUriPath && 'URI path',
    draft.redactsQueryString && 'Query string',
    ...draft.redactedHeaders.map((name) => `Header ${name}`),
  ]
    .filter(Boolean)
    .join(', ');
}

/** What the fields say, to name the stored values that a second save replaces. */
export function describeLogging(draft: LoggingDraft): FieldTexts {
  return {
    'Logging destination': destinationNameOf(draft.destinationArn),
    'Redacted fields': describeRedactedFields(draft),
    Filters: draft.filters.map(describeFilter).join('; '),
    'Default logging behavior':
      draft.filters.length > 0 ? BEHAVIOR_LABELS[draft.defaultBehavior] : '',
  };
}
