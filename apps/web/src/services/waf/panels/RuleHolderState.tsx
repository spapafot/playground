import type { ReactNode } from 'react';

import { freshData } from '../../../api/fresh-data';
import { WafQueryState } from '../components/WafQueryState';
import { useRuleHolder } from '../waf-queries';
import type { RuleGroupDetail } from '../waf-types';
import { RULE_HOLDER_TEXTS, type RuleHolderRef } from './rule-holder';

interface RuleHolderStateProps {
  holder: RuleHolderRef;
  /** For a form: waits for a state that was read after the panel opened. */
  needsFreshState?: boolean;
  children: (detail: RuleGroupDetail) => ReactNode;
}

/** Loads the web ACL or rule group of a panel about rules or response bodies. */
export function RuleHolderState({ holder, needsFreshState, children }: RuleHolderStateProps) {
  const query = useRuleHolder(holder.kind, holder.key);
  const { label, list } = RULE_HOLDER_TEXTS[holder.kind];
  return (
    <WafQueryState
      query={query}
      data={needsFreshState ? freshData(query) : query.data}
      resourceLabel={label}
      name={holder.key.name}
      list={list}
    >
      {children}
    </WafQueryState>
  );
}
