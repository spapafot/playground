import type { PanelDefinition } from '../panels/use-panels';
import { responseBodyPanel } from '../response-bodies/response-body-panels';
import { rulePanel } from '../rules/rule-panel';
import type { PanelAddress } from '../waf-paths';
import { CreateRuleGroupPanel } from './CreateRuleGroupPanel';
import { RuleGroupDetailsPanel } from './RuleGroupDetailsPanel';
import { RuleGroupHomePanel } from './RuleGroupHomePanel';

export const CREATE_RULE_GROUP_PANEL: PanelDefinition = {
  title: 'Create rule group',
  content: <CreateRuleGroupPanel />,
};

/** The panel of a rule group at an address. An unknown one shows the start panel. */
export function ruleGroupPanel(address: PanelAddress): PanelDefinition {
  const { key, panel } = address;
  const holder = { kind: 'rule-groups', key } as const;
  if (panel === 'details') {
    return {
      title: `Manage ${key.name} details`,
      content: <RuleGroupDetailsPanel ruleGroupKey={key} />,
    };
  }
  return (
    rulePanel(holder, address) ??
    responseBodyPanel(holder, address) ?? {
      title: key.name,
      content: <RuleGroupHomePanel ruleGroupKey={key} />,
    }
  );
}
