import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { CopyableValue } from '../../../components/CopyableValue';
import { PanelBody } from '../panels/PanelBody';
import { PanelCards } from '../panels/PanelCards';
import { RuleHolderState } from '../panels/RuleHolderState';
import { wafPaths } from '../waf-paths';
import type { WafKey } from '../waf-types';

/** The first panel of a rule group, with the ways to all the others. */
export function RuleGroupHomePanel({ ruleGroupKey }: { ruleGroupKey: WafKey }) {
  return (
    <RuleHolderState holder={{ kind: 'rule-groups', key: ruleGroupKey }}>
      {(ruleGroup) => (
        <PanelBody>
          <KeyValuePairs
            columns={2}
            items={[
              { label: 'ARN', value: <CopyableValue label="ARN" value={ruleGroup.arn} /> },
              { label: 'ID', value: <CopyableValue label="ID" value={ruleGroup.id} /> },
            ]}
          />
          <PanelCards
            cards={[
              {
                title: 'Manage details',
                description: 'Configure rule group details.',
                icon: 'edit',
                href: wafPaths.ruleGroup(ruleGroupKey, 'details'),
              },
              {
                title: 'Manage rules',
                description: 'Set up and modify rules that control web traffic.',
                icon: 'security',
                href: wafPaths.ruleGroup(ruleGroupKey, 'rules'),
              },
              {
                title: 'Manage custom response bodies',
                description: 'Configure custom response bodies for this rule group.',
                icon: 'script',
                href: wafPaths.ruleGroup(ruleGroupKey, 'response-bodies'),
              },
            ]}
          />
        </PanelBody>
      )}
    </RuleHolderState>
  );
}
