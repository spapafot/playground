import type { ServiceRoleChoice } from '../../../../../components/service-role';
import { serviceRoleError } from '../../../../../components/service-role';
import { DEFAULT_ACCOUNT_ID, DEFAULT_REGION } from '../../../../../config';
import { type FieldTexts, reapplyFields } from '../../../../../utils/edited-form';
import { describeServiceRole } from '../../../describe-service-role';
import type {
  CreateSubscriptionFilterInput,
  DestinationType,
  SubscriptionFilter,
} from './log-settings-types';

export type SubscriptionDestinationKind = 'lambda' | 'kinesis' | 'firehose';

export const DESTINATION_LABELS: Record<SubscriptionDestinationKind, string> = {
  lambda: 'Lambda',
  kinesis: 'Kinesis',
  firehose: 'Firehose',
};

const ARN_PREFIX = String.raw`^arn:aws[\w-]*`;
const REGION_AND_ACCOUNT = String.raw`:[a-z]{2}(-[a-z]+)+-\d:\d{12}:`;
/** The shapes CloudWatch Logs takes, so a typo gets a plain message instead of a refusal. */
const ARN_PATTERNS: Record<SubscriptionDestinationKind, RegExp> = {
  lambda: new RegExp(`${ARN_PREFIX}:lambda${REGION_AND_ACCOUNT}function:[\\w-]{1,64}(:[\\w$-]+)?$`),
  kinesis: new RegExp(`${ARN_PREFIX}:kinesis${REGION_AND_ACCOUNT}stream/[\\w.-]{1,128}$`),
  firehose: new RegExp(`${ARN_PREFIX}:firehose${REGION_AND_ACCOUNT}deliverystream/[\\w.-]{1,64}$`),
};

export const ARN_PLACEHOLDERS: Record<SubscriptionDestinationKind, string> = {
  lambda: 'arn:aws:lambda:<region>:<account id>:function:<name>',
  kinesis: 'arn:aws:kinesis:<region>:<account id>:stream/<name>',
  firehose: 'arn:aws:firehose:<region>:<account id>:deliverystream/<name>',
};

/** A typed function name, as the picker's other forms take; it is sent as the function's ARN. */
const FUNCTION_NAME_PATTERN = /^[\w-]{1,64}$/;

const ARN_ERRORS: Record<SubscriptionDestinationKind, string> = {
  lambda: `Choose a function, or enter a function name or an ARN such as ${ARN_PLACEHOLDERS.lambda}.`,
  kinesis: `Enter a Kinesis data stream ARN such as ${ARN_PLACEHOLDERS.kinesis}.`,
  firehose: `Enter a Firehose stream ARN such as ${ARN_PLACEHOLDERS.firehose}.`,
};

/** The form kind of a saved filter; filters to other destinations can't be edited here. */
export function destinationKindOf(type: DestinationType): SubscriptionDestinationKind | null {
  if (type === 'Lambda') return 'lambda';
  if (type === 'Kinesis') return 'kinesis';
  if (type === 'Firehose') return 'firehose';
  return null;
}

const FORBIDDEN_IN_FILTER_NAME = /[:*]/;
const MAX_NAME_LENGTH = 512;

export interface SubscriptionFilterDraft {
  name: string;
  filterPattern: string;
  destinationArn: string;
  role: ServiceRoleChoice;
  distribution: 'ByLogStream' | 'Random';
}

export type SubscriptionFilterErrors = Partial<Record<'name' | 'destinationArn' | 'role', string>>;

export function subscriptionFilterErrors(
  kind: SubscriptionDestinationKind,
  draft: SubscriptionFilterDraft,
): SubscriptionFilterErrors {
  const errors: SubscriptionFilterErrors = {};
  const name = draft.name.trim();
  if (!name) errors.name = 'Enter a subscription filter name.';
  else if (name.length > MAX_NAME_LENGTH) {
    errors.name = `Filter names can be up to ${MAX_NAME_LENGTH} characters.`;
  } else if (FORBIDDEN_IN_FILTER_NAME.test(name)) {
    errors.name = 'Filter names cannot contain ":" or "*".';
  }
  const destination = draft.destinationArn.trim();
  const isFunctionName = kind === 'lambda' && FUNCTION_NAME_PATTERN.test(destination);
  if (!isFunctionName && !ARN_PATTERNS[kind].test(destination)) {
    errors.destinationArn = ARN_ERRORS[kind];
  }
  if (kind !== 'lambda') {
    const roleError = serviceRoleError(draft.role);
    if (roleError) errors.role = roleError;
  }
  return errors;
}

/** The user's changes, put into the filter as somebody else saved it meanwhile. */
export function reapplySubscriptionFilterEdits(
  opened: SubscriptionFilterDraft,
  current: SubscriptionFilterDraft,
  reopened: SubscriptionFilterDraft,
): SubscriptionFilterDraft {
  // The role is the one that may write to the destination, and the distribution is for its shards
  return reapplyFields(opened, current, reopened, [['destinationArn', 'role', 'distribution']]);
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeSubscriptionFilter(draft: SubscriptionFilterDraft): FieldTexts {
  // A function needs no role; its draft holds only the name that the form suggests for a new one
  const destination = draft.destinationArn.trim();
  const isFunction =
    ARN_PATTERNS.lambda.test(destination) || FUNCTION_NAME_PATTERN.test(destination);
  return {
    'Destination ARN': draft.destinationArn,
    'Service role': isFunction ? '' : describeServiceRole(draft.role),
    'Distribution method': draft.distribution === 'Random' ? 'Random' : 'By log stream',
    'Subscription filter pattern': draft.filterPattern,
  };
}

export function toCreateSubscriptionFilterInput(
  kind: SubscriptionDestinationKind,
  draft: SubscriptionFilterDraft,
): CreateSubscriptionFilterInput {
  const base = { name: draft.name.trim(), filterPattern: draft.filterPattern };
  if (kind === 'lambda') {
    const functionArn = draft.destinationArn.trim();
    return {
      ...base,
      destination: {
        type: 'lambda',
        functionArn: FUNCTION_NAME_PATTERN.test(functionArn)
          ? `arn:aws:lambda:${DEFAULT_REGION}:${DEFAULT_ACCOUNT_ID}:function:${functionArn}`
          : functionArn,
      },
    };
  }
  const role =
    draft.role.mode === 'new'
      ? { newRoleName: draft.role.roleName }
      : { roleArn: draft.role.roleArn ?? '' };
  return {
    ...base,
    destination: { type: kind, streamArn: draft.destinationArn.trim(), role },
    ...(kind === 'kinesis' ? { distribution: draft.distribution } : {}),
  };
}

/** The form's values for a saved filter, so editing starts from what is stored. */
export function draftFromFilter(
  filter: SubscriptionFilter,
  defaultRole: ServiceRoleChoice,
): SubscriptionFilterDraft {
  return {
    name: filter.name,
    filterPattern: filter.filterPattern,
    destinationArn: filter.destinationArn,
    role: filter.roleArn ? { mode: 'existing', roleArn: filter.roleArn } : defaultRole,
    distribution: filter.distribution === 'Random' ? 'Random' : 'ByLogStream',
  };
}
