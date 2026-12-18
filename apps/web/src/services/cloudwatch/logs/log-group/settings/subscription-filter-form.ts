import type { ServiceRoleChoice } from '../../../../../components/service-role';
import { serviceRoleError } from '../../../../../components/service-role';
import type { CreateSubscriptionFilterInput } from './log-settings-types';

export type SubscriptionDestinationKind = 'lambda' | 'kinesis' | 'firehose';

export const DESTINATION_LABELS: Record<SubscriptionDestinationKind, string> = {
  lambda: 'Lambda',
  kinesis: 'Kinesis',
  firehose: 'Firehose',
};

const ARN_SERVICES: Record<SubscriptionDestinationKind, string> = {
  lambda: 'lambda',
  kinesis: 'kinesis',
  firehose: 'firehose',
};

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

function arnServiceOf(arn: string): string | undefined {
  const parts = arn.trim().split(':');
  return parts[0] === 'arn' ? parts[2] : undefined;
}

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
  if (arnServiceOf(draft.destinationArn) !== ARN_SERVICES[kind]) {
    errors.destinationArn =
      kind === 'lambda'
        ? 'Choose a function, or enter the ARN of a Lambda function.'
        : `Enter the ARN of a ${kind === 'kinesis' ? 'Kinesis data stream' : 'Firehose stream'}.`;
  }
  if (kind !== 'lambda') {
    const roleError = serviceRoleError(draft.role);
    if (roleError) errors.role = roleError;
  }
  return errors;
}

export function toCreateSubscriptionFilterInput(
  kind: SubscriptionDestinationKind,
  draft: SubscriptionFilterDraft,
): CreateSubscriptionFilterInput {
  const base = { name: draft.name.trim(), filterPattern: draft.filterPattern };
  if (kind === 'lambda') {
    return { ...base, destination: { type: 'lambda', functionArn: draft.destinationArn.trim() } };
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
