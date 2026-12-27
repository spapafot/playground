import { changedFields } from '../../../utils/changed-fields';
import { errorsOfChanges, type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import { isSubscriptionSourceType, sourceTypeNames } from './operations-format';
import type {
  EventSubscription,
  EventSubscriptionInput,
  ModifyEventSubscriptionInput,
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
  /** The chosen sources or categories were dropped: the source type changed elsewhere. */
  hasLostChoice?: boolean;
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

type SubscriptionSettings = Omit<EventSubscriptionInput, 'sourceType'> &
  Pick<EventSubscriptionFormState, 'sourceType'>;

function toSettings(state: EventSubscriptionFormState): SubscriptionSettings {
  return {
    snsTopicArn: state.snsTopicArn,
    sourceType: state.sourceType,
    sourceIds: state.allSources ? [] : state.sourceIds,
    eventCategories: state.allCategories ? [] : state.eventCategories,
    enabled: state.enabled,
  };
}

/** What a create sends, or null without a source type. */
export function toSubscriptionInput(
  state: EventSubscriptionFormState,
): EventSubscriptionInput | null {
  const { sourceType, ...settings } = toSettings(state);
  return sourceType && { ...settings, sourceType };
}

/** What an edit sends, or null when nothing was changed. */
export function subscriptionChanges(
  state: EventSubscriptionFormState,
  stored: EventSubscription,
): ModifyEventSubscriptionInput | null {
  const edited = toSettings(state);
  const { sourceType: newSourceType, ...otherChanges } = changedFields(
    toSettings(formFromSubscription(stored)),
    edited,
  );
  const changes: Partial<EventSubscriptionInput> = {
    ...otherChanges,
    ...(newSourceType && { sourceType: newSourceType }),
  };
  if (Object.keys(changes).length === 0) return null;
  const { sourceType, sourceIds, eventCategories } = stored;
  return {
    ...changes,
    // The sources and categories belong to their source type
    ...(changes.sourceType
      ? { sourceIds: edited.sourceIds, eventCategories: edited.eventCategories }
      : {}),
    loaded: { sourceType, sourceIds, eventCategories },
  };
}

/** The errors of an edit, without those about stored settings that the user left alone. */
export function editErrors(
  state: EventSubscriptionFormState,
  opened: EventSubscriptionFormState,
): EventSubscriptionFormErrors {
  return errorsOfChanges(validateSubscriptionForm(state, false), state, opened, {
    sourceType: ['sourceType', 'allSources', 'sourceIds', 'allCategories', 'eventCategories'],
    sourceIds: ['sourceType', 'allSources', 'sourceIds'],
    eventCategories: ['sourceType', 'allCategories', 'eventCategories'],
  });
}

const SELECTION_FIELDS = [
  'sourceType',
  'allSources',
  'sourceIds',
  'allCategories',
  'eventCategories',
] as const;

/**
 * The form after a refused save. A new source type of the user stays with its sources and
 * categories. When the source type changed elsewhere, the ones that the user chose are not of
 * that type, so the form shows the new selection.
 */
export function reapplySubscription(
  opened: EventSubscriptionFormState,
  current: EventSubscriptionFormState,
  reopened: EventSubscriptionFormState,
): EventSubscriptionFormState {
  if (current.sourceType !== opened.sourceType) {
    return reapplyFields(opened, current, reopened, [SELECTION_FIELDS]);
  }
  const base = { ...current };
  if (reopened.sourceType !== opened.sourceType) {
    const choice = changedFields(opened, current);
    base.hasLostChoice ||= SELECTION_FIELDS.some((field) => field in choice);
    for (const field of SELECTION_FIELDS) Object.assign(base, { [field]: opened[field] });
  }
  return reapplyFields(opened, base, reopened, [
    ['allSources', 'sourceIds'],
    ['allCategories', 'eventCategories'],
  ]);
}

const LOST_CHOICE_NOTE =
  'Only the sources and event categories that you chose are gone, because the source type is another one now.';

/** What the alert says about a refused save besides the replaced values. */
export function subscriptionNotes({ hasLostChoice }: EventSubscriptionFormState): string[] {
  return hasLostChoice ? [LOST_CHOICE_NOTE] : [];
}

/** What the form says, for the alert that names the stored values which a save replaces. */
export function describeSubscription(state: EventSubscriptionFormState): FieldTexts {
  const { snsTopicArn, sourceType, sourceIds, eventCategories, enabled } = toSettings(state);
  return {
    'SNS topic': snsTopicArn,
    'Source type': sourceType ? sourceTypeNames(sourceType).label : '',
    Sources: sourceIds.join(', ') || 'all',
    'Event categories': eventCategories.join(', ') || 'all',
    Enabled: enabled ? 'Yes' : 'No',
  };
}
