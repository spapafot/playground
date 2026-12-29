import type { RuleHolderRef } from '../panels/rule-holder';
import type { PanelDefinition } from '../panels/use-panels';
import type { PanelAddress } from '../waf-paths';
import { AddRulePanel, ChooseRuleTypePanel } from './AddRulePanels';
import { newManagedGroup, newOwnGroup } from './group-draft';
import { ManagedGroupsPanel } from './ManagedGroupsPanel';
import { NEW_IP_SET_ARN } from './new-addresses';
import { managedRuleName } from './new-rule';
import { newCustomDraft, newGroupDraft, newRateDraft } from './rule-draft';
import { EditRulePanel, NewRulePanel } from './RulePanels';
import { RulesPanel } from './RulesPanel';
import { NEW_STATEMENT, type StatementDraft } from './statement-draft';

const oneStatement = (statement: StatementDraft) =>
  newCustomDraft({ combination: 'one', statements: [statement] });

/** The panels about rules, which web ACLs and rule groups share. Null for all others. */
export function rulePanel(
  holder: RuleHolderRef,
  { panel, item }: PanelAddress,
): PanelDefinition | null {
  const { name } = holder.key;
  const rules = { text: `Manage rules for ${name}`, panel: 'rules' } as const;
  const addRule = { text: `Add new rule for ${name}`, panel: 'add-rule' } as const;
  const ruleTypes = { text: `Choose rule type for ${name}`, panel: 'add-custom-rule' } as const;

  switch (panel) {
    case 'rules':
      return { title: rules.text, content: <RulesPanel holder={holder} /> };
    case 'rule':
      return {
        title: item ?? 'Rule',
        content: <EditRulePanel holder={holder} ruleName={item ?? ''} />,
      };
    case 'add-rule':
      return { title: addRule.text, content: <AddRulePanel holder={holder} /> };
    case 'add-custom-rule':
      return { title: ruleTypes.text, content: <ChooseRuleTypePanel holder={holder} /> };
    case 'add-ip-rule':
      return {
        title: `Add IP-based rule for ${name}`,
        content: (
          <NewRulePanel
            holder={holder}
            back={ruleTypes}
            shortForm="ip"
            draft={oneStatement({ ...NEW_STATEMENT, inspect: 'ip', ipSetArn: NEW_IP_SET_ARN })}
          />
        ),
      };
    case 'add-geo-rule':
      return {
        title: `Add geo-based rule for ${name}`,
        content: (
          <NewRulePanel
            holder={holder}
            back={ruleTypes}
            shortForm="geo"
            draft={oneStatement({ ...NEW_STATEMENT, inspect: 'geo' })}
          />
        ),
      };
    case 'add-rate-rule':
      return {
        title: `Add rate-based rule for ${name}`,
        content: <NewRulePanel holder={holder} back={ruleTypes} draft={newRateDraft()} />,
      };
    case 'build-rule':
      return {
        title: `Add custom rule for ${name}`,
        content: <NewRulePanel holder={holder} back={ruleTypes} draft={newCustomDraft()} />,
      };
    case 'add-managed-group':
      return {
        title: `Add AWS-managed rule group for ${name}`,
        content: <ManagedGroupsPanel holder={holder} />,
      };
    case 'managed-group': {
      const [vendorName = '', groupName = ''] = item?.split('/') ?? [];
      const ruleName = managedRuleName(vendorName, groupName);
      return {
        title: ruleName,
        content: (
          <NewRulePanel
            holder={holder}
            back={rules}
            draft={newGroupDraft(ruleName, newManagedGroup(vendorName, groupName))}
          />
        ),
      };
    }
    case 'add-own-group':
      return {
        title: `Add custom rule group for ${name}`,
        content: (
          <NewRulePanel holder={holder} back={addRule} draft={newGroupDraft('', newOwnGroup(''))} />
        ),
      };
    default:
      return null;
  }
}
