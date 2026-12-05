import { isSubscriptionSourceType, sourceTypeNames } from './operations-format';
import type {
  EventSubscription,
  EventSubscriptionInput,
  SubscriptionSourceType,
} from './operations-types';

// "The name must be less than 255 characters."
export const MAX_SUBSCRIPTION_NAME_LENGTH = 254;
const SUBSCRIPTION_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;

export interface EventSubscriptionFormState {
  name: string;
  enabled: boolean;
  snsTopicArn: string;
  /** Null until one is chosen; a subscription made through the API may have none. */
  sourceType: SubscriptionSourceType | null;
  allSources: boolean;
  sourceIds: string[];
  allCategories: boolean;
  eventCategories: string[];
}

export type EventSubscriptionFormErrors = Partial<
  Record<'name' | 'snsTopicArn' | 'sourceType' | 'sourceIds' | 'eventCategories', string>
>;

export const EMPTY_SUBSCRIPTION_FORM: EventSubscriptionFormState = {
  name: '',
  enabled: true,
  snsTopicArn: '',
  sourceType: null,
  allSources: true,
  sourceIds: [],
  allCategories: true,
  eventCategories: [],
};

export function formFromSubscription(subscription: EventSubscription): EventSubscriptionFormState {
  return {
    name: subscription.name,
    enabled: subscription.enabled,
    snsTopicArn: subscription.snsTopicArn,
    sourceType: isSubscriptionSourceType(subscription.sourceType) ? subscription.sourceType : null,
    allSources: subscription.sourceIds.length === 0,
    sourceIds: subscription.sourceIds,
    allCategories: subscription.eventCategories.length === 0,
    eventCategories: subscription.eventCategories,
  };
}

/** The new state after a change; another source type drops the chosen sources and categories. */
export function updateForm(
  state: EventSubscriptionFormState,
  patch: Partial<EventSubscriptionFormState>,
): EventSubscriptionFormState {
  const next = { ...state, ...patch };
  if (patch.sourceType !== undefined && patch.sourceType !== state.sourceType) {
    return { ...next, sourceIds: [], eventCategories: [] };
  }
  return next;
}

export function validateSubscriptionForm(
  state: EventSubscriptionFormState,
  checkName: boolean,
): EventSubscriptionFormErrors {
  const errors: EventSubscriptionFormErrors = {};
  const name = state.name.trim();
  if (checkName) {
    if (name === '') {
      errors.name = 'Enter a name.';
    } else if (name.length > MAX_SUBSCRIPTION_NAME_LENGTH) {
      errors.name = 'The name must be less than 255 characters.';
    } else if (!SUBSCRIPTION_NAME_PATTERN.test(name)) {
      errors.name = 'Use only letters, digits, hyphens and underscores.';
    }
  }
  if (state.snsTopicArn === '') errors.snsTopicArn = 'Choose an SNS topic.';
  if (state.sourceType === null) {
    errors.sourceType = 'Choose a source type.';
  } else if (!state.allSources && state.sourceIds.length === 0) {
    errors.sourceIds = `Select at least one ${sourceTypeNames(state.sourceType).singular}.`;
  }
  if (!state.allCategories && state.eventCategories.length === 0) {
    errors.eventCategories = 'Select at least one event category.';
  }
  return errors;
}

export function hasErrors(errors: EventSubscriptionFormErrors): boolean {
  return Object.keys(errors).length > 0;
}

/** What the API takes; call only after validateSubscriptionForm found nothing. */
export function toSubscriptionInput(state: EventSubscriptionFormState): EventSubscriptionInput {
  return {
    snsTopicArn: state.snsTopicArn,
    sourceType: state.sourceType ?? 'db-instance',
    sourceIds: state.allSources ? [] : state.sourceIds,
    eventCategories: state.allCategories ? [] : state.eventCategories,
    enabled: state.enabled,
  };
}
