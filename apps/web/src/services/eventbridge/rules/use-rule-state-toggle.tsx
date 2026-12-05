import { useNotifications, useReportError } from '../../../shell/notifications';
import { useSetRuleState } from '../eventbridge-queries';
import type { RuleBatchResult, RuleRef, RuleState } from '../eventbridge-types';

interface StateToggleTarget {
  name: string;
  eventBusName: string;
  state: RuleState;
}

/** "Disable" when every rule is enabled, otherwise "Enable", as on the console's rules list. */
export function nextRuleState(rules: StateToggleTarget[]): RuleState {
  const allEnabled = rules.length > 0 && rules.every((rule) => rule.state === 'ENABLED');
  return allEnabled ? 'DISABLED' : 'ENABLED';
}

export function ruleStateActionLabel(state: RuleState): string {
  return state === 'ENABLED' ? 'Enable' : 'Disable';
}

function formatChangedMessage(rules: RuleRef[], state: RuleState): string {
  const verb = state === 'ENABLED' ? 'enabled' : 'disabled';
  const [onlyRule] = rules;
  if (rules.length === 1 && onlyRule) {
    return `Rule ${onlyRule.name} was ${verb}.`;
  }
  return `${rules.length} rules were ${verb}.`;
}

/** Applies EnableRule or DisableRule to the given rules and reports the outcome as flashes. */
export function useRuleStateToggle(): {
  toggle: (rules: StateToggleTarget[]) => void;
  isPending: boolean;
} {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setRuleState = useSetRuleState();

  function reportResult(result: RuleBatchResult, state: RuleState): void {
    if (result.succeeded.length > 0) {
      notify({ type: 'success', content: formatChangedMessage(result.succeeded, state) });
    }
    if (result.failed.length > 0) {
      const action = state === 'ENABLED' ? 'enable' : 'disable';
      const ruleWord = result.failed.length === 1 ? 'rule' : 'rules';
      notify({
        type: 'error',
        header: `Failed to ${action} ${result.failed.length} ${ruleWord}`,
        content: (
          <ul className="playground-eventbridge-name-list">
            {result.failed.map((failure) => (
              <li key={`${failure.rule.eventBusName}/${failure.rule.name}`}>
                {failure.rule.name}: {failure.message}
              </li>
            ))}
          </ul>
        ),
      });
    }
  }

  function toggle(rules: StateToggleTarget[]): void {
    const state = nextRuleState(rules);
    const ruleRefs = rules.map(({ name, eventBusName }) => ({ name, eventBusName }));
    setRuleState.mutate(
      { rules: ruleRefs, state },
      {
        onSuccess: (result) => reportResult(result, state),
        onError: (error) => reportError(error, 'Failed to change the rule status'),
      },
    );
  }

  return { toggle, isPending: setRuleState.isPending };
}
