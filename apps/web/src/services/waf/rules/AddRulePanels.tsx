import Button from '@cloudscape-design/components/button';
import Cards from '@cloudscape-design/components/cards';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { type ReactNode, useState } from 'react';

import { usePanelNavigation } from '../panels/panel-navigation';
import { PanelBody } from '../panels/PanelBody';
import type { RuleHolderRef } from '../panels/rule-holder';
import type { RulePanelId } from '../waf-paths';

interface Choice {
  /** The panel that comes next. */
  panel: RulePanelId;
  title: string;
  description: string;
}

const CUSTOM_RULE: Choice = {
  panel: 'add-custom-rule',
  title: 'Custom rule',
  description:
    'Define custom criteria for web request inspection. Create complex logic with multiple rule statements.',
};
const SOURCES: readonly Choice[] = [
  CUSTOM_RULE,
  {
    panel: 'add-managed-group',
    title: 'AWS-managed rule group',
    description:
      'AWS-managed rules protect against web exploits and bot traffic with pre-configured rule groups maintained by security experts.',
  },
  {
    panel: 'add-own-group',
    title: 'Custom rule group',
    description: 'Use a rule group to combine rules into a single logical set.',
  },
];

const RULE_TYPES: readonly Choice[] = [
  {
    panel: 'add-ip-rule',
    title: 'IP-based rule',
    description:
      'Block or allow specific IP addresses and ranges that match your security requirements.',
  },
  {
    panel: 'add-geo-rule',
    title: 'Geo-based rule',
    description:
      'Block or allow country-specific web traffic to protect applications from attacks.',
  },
  {
    panel: 'add-rate-rule',
    title: 'Rate-based rule',
    description: 'Block IPs that exceed request limits you set to prevent brute force attacks.',
  },
  {
    panel: 'build-rule',
    title: 'Custom rule',
    description:
      'Create advanced rules with multiple conditions and AWS WAF statements for specific security needs.',
  },
];

interface ChoicePanelProps {
  back: { text: string; panel: RulePanelId };
  next: RulePanelId;
  children: ReactNode;
}

function ChoicePanel({ back, next, children }: ChoicePanelProps) {
  const { open } = usePanelNavigation();
  return (
    <PanelBody
      back={back}
      footer={
        <SpaceBetween direction="horizontal" size="xs">
          <Button variant="link" onClick={() => open('rules')}>
            Cancel
          </Button>
          <Button onClick={() => open(next)}>Next</Button>
        </SpaceBetween>
      }
    >
      {children}
    </PanelBody>
  );
}

/** The first step of a new rule: an own rule, or a group of rules. */
export function AddRulePanel({ holder }: { holder: RuleHolderRef }) {
  const [selected, setSelected] = useState(CUSTOM_RULE);
  return (
    <ChoicePanel
      back={{ text: `Manage rules for ${holder.key.name}`, panel: 'rules' }}
      next={selected.panel}
    >
      <Cards
        items={SOURCES}
        trackBy="panel"
        cardsPerRow={[{ cards: 1 }]}
        selectionType="single"
        selectedItems={[selected]}
        entireCardClickable
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems[0] ?? CUSTOM_RULE)}
        cardDefinition={{
          header: ({ title }) => title,
          sections: [{ id: 'description', content: ({ description }) => description }],
        }}
        ariaLabels={{
          selectionGroupLabel: 'Kind of rule',
          itemSelectionLabel: (_selection, { title }) => title,
        }}
      />
    </ChoicePanel>
  );
}

/** The second step of an own rule: which form to build it with. */
export function ChooseRuleTypePanel({ holder }: { holder: RuleHolderRef }) {
  const { name } = holder.key;
  const [selected, setSelected] = useState<RulePanelId>('add-ip-rule');
  return (
    <ChoicePanel
      back={
        holder.kind === 'web-acls'
          ? { text: `Add new rule for ${name}`, panel: 'add-rule' }
          : { text: `Manage rules for ${name}`, panel: 'rules' }
      }
      next={selected}
    >
      <Tiles
        ariaLabel="Rule type"
        columns={1}
        value={selected}
        items={RULE_TYPES.map(({ panel, title, description }) => ({
          value: panel,
          label: title,
          description,
        }))}
        onChange={({ detail }) => setSelected(detail.value as RulePanelId)}
      />
    </ChoicePanel>
  );
}
