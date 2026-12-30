import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { FieldGroup } from '../components/FieldGroup';
import { RULE_HOLDER_TEXTS, type RuleHolderRef } from '../panels/rule-holder';
import { CapacityBar } from '../web-acls/CapacityBar';
import { MAX_CAPACITY } from '../waf-labels';
import { useRuleCapacities } from '../waf-queries';
import type { NewRule, RuleGroupDetail } from '../waf-types';
import { useRuleCapacity } from './use-rule-capacity';

const sum = (numbers: readonly (number | null)[]) =>
  numbers.reduce<number>((total, number) => total + (number ?? 0), 0);

interface RuleCapacityProps {
  holder: RuleHolderRef;
  detail: RuleGroupDetail;
  /** Null while something is missing or wrong. */
  newRule: NewRule | null;
  /** The name of the rule that a save replaces. */
  replacedName: string | undefined;
}

/** What the rule costs, and what the web ACL or rule group uses with it, before it is saved. */
export function RuleCapacity({ holder, detail, newRule, replacedName }: RuleCapacityProps) {
  const { kind, key } = holder;
  const { data: capacities } = useRuleCapacities(kind, key);
  // WAF can only count a rule whose IP set exists
  const isCountable = newRule !== null && !newRule.newIpSet;
  const { data: capacity, error } = useRuleCapacity(key.scope, isCountable ? newRule.rule : null);
  const { label } = RULE_HOLDER_TEXTS[kind];

  function renderCapacity() {
    if (!newRule) return 'Shown when the rule is complete.';
    if (!isCountable)
      return 'AWS WAF counts it when the IP set exists. A statement with an IP set uses 1 WCU.';
    if (error) {
      return (
        <StatusIndicator type="error">{`AWS WAF doesn't accept the rule: ${error.message}`}</StatusIndicator>
      );
    }
    if (capacity === undefined || !capacities) {
      return <StatusIndicator type="loading">Calculating the capacity</StatusIndicator>;
    }
    const replaced = replacedName === undefined ? 0 : (capacities[replacedName] ?? 0);
    const total = sum(Object.values(capacities)) - replaced + capacity;
    const limit = kind === 'web-acls' ? MAX_CAPACITY : (detail.document.Capacity ?? MAX_CAPACITY);
    return (
      <SpaceBetween size="xs">
        <div>
          {`Web ACL capacity units (WCUs) of the rule: ${capacity}. With it, the ${label} uses:`}
        </div>
        <CapacityBar capacity={total} limit={limit} />
        {total > limit && (
          <StatusIndicator type="warning">
            {`This is more than the ${label} can have, so AWS WAF will refuse the rule.`}
          </StatusIndicator>
        )}
      </SpaceBetween>
    );
  }

  return (
    <FieldGroup label="Capacity">
      <Box variant="div">{renderCapacity()}</Box>
    </FieldGroup>
  );
}
