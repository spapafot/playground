import { DEFAULT_EVENT_BUS_NAME } from '../eventbridge-paths';
import { useRules } from '../eventbridge-queries';

export const DEFAULT_BUS_DELETE_REASON = "The default event bus can't be deleted.";
export const BUS_HAS_RULES_DELETE_REASON =
  'Delete the rules and archives of this event bus before you delete it.';

export interface EventBusDeleteState {
  isDisabled: boolean;
  disabledReason: string | undefined;
}

/**
 * Whether "Delete" is offered for a bus. The emulator refuses to delete the default bus and
 * any bus that still has rules, so both cases are explained instead of failing on confirm.
 * Pass undefined while nothing is selected.
 */
export function useEventBusDeleteState(eventBusName: string | undefined): EventBusDeleteState {
  const isDefault = eventBusName === DEFAULT_EVENT_BUS_NAME;
  const { data: rules } = useRules(eventBusName ?? '', {
    enabled: eventBusName !== undefined && !isDefault,
  });

  if (eventBusName === undefined) {
    return { isDisabled: true, disabledReason: undefined };
  }
  if (isDefault) {
    return { isDisabled: true, disabledReason: DEFAULT_BUS_DELETE_REASON };
  }
  if (rules && rules.length > 0) {
    return { isDisabled: true, disabledReason: BUS_HAS_RULES_DELETE_REASON };
  }
  return { isDisabled: false, disabledReason: undefined };
}
