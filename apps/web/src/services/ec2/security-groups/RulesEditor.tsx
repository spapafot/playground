import Alert from '@cloudscape-design/components/alert';
import AttributeEditor, {
  type AttributeEditorProps,
} from '@cloudscape-design/components/attribute-editor';
import Autosuggest, { type AutosuggestProps } from '@cloudscape-design/components/autosuggest';
import Box from '@cloudscape-design/components/box';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import TokenGroup from '@cloudscape-design/components/token-group';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { MISSING_VALUE } from '../ec2-format';
import { useSecurityGroupOptions } from '../shared/network-queries';
import { useHeldWhilePressed } from '../shared/use-held-while-pressed';
import {
  ANYWHERE_SOURCES,
  ICMP_TYPES,
  RULE_TYPES,
  SOURCE_TYPE_LABELS,
  draftPortRangeText,
  draftProtocolText,
  icmpTypeLabel,
  isOpenToAnywhere,
  newRuleDraft,
  ruleTypeOfDraft,
  sourceTypeOf,
  validateRuleDraft,
  type RuleDraft,
  type SourceType,
} from './security-group-rules';
import { usePrefixLists } from './security-groups-queries';
import type { RuleDirection } from './security-group-types';

const RULE_TYPE_OPTIONS: SelectProps.Option[] = RULE_TYPES.map((type) => ({
  value: type.id,
  label: type.label,
}));

const ICMP_TYPE_VALUES = ICMP_TYPES.map((type) => type.value);

/** The console's types, and the type of an existing rule that is not one of them. */
function icmpTypeOptions(draft: RuleDraft): SelectProps.Option[] {
  const loadedType = draft.loaded?.fields.icmpType ?? draft.icmpType;
  const values = ICMP_TYPE_VALUES.includes(loadedType)
    ? ICMP_TYPE_VALUES
    : [loadedType, ...ICMP_TYPE_VALUES];
  return values.map((value) => ({ value: String(value), label: icmpTypeLabel(value) }));
}

const SOURCE_TYPE_OPTIONS: SelectProps.Option[] = (
  Object.entries(SOURCE_TYPE_LABELS) as [SourceType, string][]
).map(([value, label]) => ({ value, label }));

/**
 * One row per rule on wide screens, with room for every label on one line and for a long port
 * range; two fields per row on narrow ones. AttributeEditor needs a layout for more than six
 * fields.
 */
const GRID_WITH_RULE_IDS: AttributeEditorProps.GridLayout[] = [
  { breakpoint: 'l', rows: [[8, 9, 5, 6, 7, 7, 9]], removeButton: { width: 'auto' } },
  { rows: [[1, 1], [1, 1], [1, 1], [1]] },
];
const GRID_WITHOUT_RULE_IDS: AttributeEditorProps.GridLayout[] = [
  { breakpoint: 'l', rows: [[8, 6, 6, 7, 8, 8]], removeButton: { width: 'auto' } },
  {
    rows: [
      [1, 1],
      [1, 1],
      [1, 1],
    ],
  },
];

const WARNINGS: Record<RuleDirection, string> = {
  inbound:
    'Rules with source of 0.0.0.0/0 or ::/0 allow all IP addresses to access your instance. We recommend setting security group rules to allow access from known IP addresses only.',
  outbound:
    'Rules with destination of 0.0.0.0/0 or ::/0 allow your instances to send traffic to any IPv4 or IPv6 address. We recommend setting security group rules to be more restrictive and to only allow traffic to specific known IP addresses.',
};

interface RulesEditorProps {
  direction: RuleDirection;
  drafts: RuleDraft[];
  onChange: (drafts: RuleDraft[]) => void;
  /** Errors stay hidden until the first save. */
  showErrors: boolean;
  /** The edit pages show each rule's ID; the create form has no IDs yet. */
  showRuleIds: boolean;
  /** Offers this VPC's groups as sources. */
  vpcId?: string;
  empty: string;
}

interface SourceFieldProps {
  draft: RuleDraft;
  ariaLabel: string;
  options: AutosuggestProps.Options;
  invalid: boolean;
  onChange: (source: string) => void;
}

/** The console's "CIDR selector": suggestions or typed text, shown as one token below. */
function SourceField({ draft, ariaLabel, options, invalid, onChange }: SourceFieldProps) {
  const [text, setText] = useState('');

  function commit(value: string): void {
    const source = value.trim();
    if (!source) return;
    onChange(source);
    setText('');
  }

  return (
    <SpaceBetween size="xxs">
      <Autosuggest
        value={text}
        ariaLabel={ariaLabel}
        invalid={invalid}
        options={options}
        filteringType="auto"
        enteredTextLabel={(value) => `Use: "${value}"`}
        empty="No matches found"
        expandToViewport
        onChange={({ detail }) => setText(detail.value)}
        onSelect={({ detail }) => commit(detail.value)}
        onBlur={() => commit(text)}
      />
      {draft.source ? (
        <TokenGroup
          items={[{ label: draft.source, dismissLabel: `Remove token for ${draft.source}` }]}
          onDismiss={() => onChange('')}
        />
      ) : null}
    </SpaceBetween>
  );
}

/** The rule rows of Edit inbound/outbound rules and Create security group. */
export function RulesEditor({
  direction,
  drafts,
  onChange,
  showErrors,
  showRuleIds,
  vpcId,
  empty,
}: RulesEditorProps) {
  const [isWarningDismissed, setIsWarningDismissed] = useState(false);
  // A source typed just before a click on Save adds a token and maybe the warning above the button
  const shownDrafts = useHeldWhilePressed(drafts);
  const groups = useSecurityGroupOptions(vpcId);
  const prefixLists = usePrefixLists();
  const isInbound = direction === 'inbound';
  const rowPrefix = isInbound ? 'Inbound rule' : 'Outbound rule';
  const sourceLabel = isInbound ? 'Source' : 'Destination';
  const sourceTypeLabel = isInbound ? 'Source type' : 'Destination type';
  const sourceOptions: AutosuggestProps.Options = [
    {
      label: 'Security Groups',
      options: (groups.data ?? []).map((group) => ({
        value: group.groupId,
        label: group.groupId,
        description: group.groupName,
      })),
    },
    {
      label: 'Prefix lists',
      options: (prefixLists.data ?? []).map((prefixList) => ({
        value: prefixList.prefixListId,
        label: prefixList.prefixListId,
        description: prefixList.prefixListName,
      })),
    },
  ];

  function update(index: number, changes: Partial<RuleDraft>): void {
    onChange(
      drafts.map((draft, draftIndex) => (draftIndex === index ? { ...draft, ...changes } : draft)),
    );
  }

  function errorsOf(draft: RuleDraft) {
    return showErrors ? validateRuleDraft(draft, direction) : {};
  }

  const aria = (index: number, field: string) => `${rowPrefix} ${index + 1} ${field}`;

  const definition: AttributeEditorProps.FieldDefinition<RuleDraft>[] = [
    ...(showRuleIds
      ? [
          {
            label: 'Security group rule ID',
            control: (draft: RuleDraft) => (
              <Box padding={{ top: 'xxs' }}>{draft.ruleId ?? MISSING_VALUE}</Box>
            ),
          },
        ]
      : []),
    {
      label: 'Type',
      info: <InfoLink topic="Type" />,
      control: (draft, index) => (
        <Select
          ariaLabel={aria(index, 'Type')}
          options={RULE_TYPE_OPTIONS}
          filteringType="auto"
          expandToViewport
          selectedOption={RULE_TYPE_OPTIONS.find((option) => option.value === draft.typeId) ?? null}
          onChange={({ detail }) => update(index, { typeId: detail.selectedOption.value ?? '' })}
        />
      ),
    },
    {
      label: 'Protocol',
      info: <InfoLink topic="Protocol" />,
      control: (draft, index) => {
        const type = ruleTypeOfDraft(draft);
        if (type.ports === 'icmp') {
          const options = icmpTypeOptions(draft);
          return (
            <Select
              ariaLabel={aria(index, 'Protocol')}
              options={options}
              expandToViewport
              selectedOption={
                options.find((option) => option.value === String(draft.icmpType)) ?? null
              }
              onChange={({ detail }) =>
                update(index, { icmpType: Number(detail.selectedOption.value) })
              }
            />
          );
        }
        return (
          <Input
            ariaLabel={aria(index, 'Protocol')}
            value={draftProtocolText(draft)}
            disabled={type.protocol !== 'custom'}
            inputMode="numeric"
            invalid={Boolean(errorsOf(draft).protocolNumber)}
            onChange={({ detail }) => update(index, { protocolNumber: detail.value })}
          />
        );
      },
      errorText: (draft) => errorsOf(draft).protocolNumber,
    },
    {
      label: 'Port range',
      info: <InfoLink topic="Port range" />,
      control: (draft, index) => (
        <Input
          ariaLabel={aria(index, 'Port range')}
          value={draftPortRangeText(draft)}
          disabled={ruleTypeOfDraft(draft).ports !== 'editable'}
          invalid={Boolean(errorsOf(draft).portRange)}
          onChange={({ detail }) => update(index, { portRange: detail.value })}
        />
      ),
      errorText: (draft) => errorsOf(draft).portRange,
    },
    {
      label: sourceTypeLabel,
      info: <InfoLink topic={sourceTypeLabel} />,
      control: (draft, index) => (
        <Select
          ariaLabel={aria(index, sourceTypeLabel)}
          options={SOURCE_TYPE_OPTIONS}
          expandToViewport
          selectedOption={
            SOURCE_TYPE_OPTIONS.find((option) => option.value === sourceTypeOf(draft.source)) ??
            null
          }
          onChange={({ detail }) => {
            const sourceType = detail.selectedOption.value as SourceType;
            if (sourceType === 'custom') {
              update(index, { source: isOpenToAnywhere(draft.source) ? '' : draft.source });
            } else {
              update(index, { source: ANYWHERE_SOURCES[sourceType] });
            }
          }}
        />
      ),
    },
    {
      label: sourceLabel,
      info: <InfoLink topic={sourceLabel} />,
      control: (draft, index) => (
        <SourceField
          draft={draft}
          ariaLabel={aria(index, 'CIDR selector')}
          options={sourceOptions}
          invalid={Boolean(errorsOf(draft).source)}
          onChange={(source) => update(index, { source })}
        />
      ),
      errorText: (draft) => errorsOf(draft).source,
    },
    {
      label: 'Description - optional',
      info: <InfoLink topic="Description" />,
      control: (draft, index) => (
        <Input
          ariaLabel={aria(index, 'Description - optional')}
          value={draft.description}
          invalid={Boolean(errorsOf(draft).description)}
          onChange={({ detail }) => update(index, { description: detail.value })}
        />
      ),
      errorText: (draft) => errorsOf(draft).description,
    },
  ];

  const isOpen = shownDrafts.some((draft) => isOpenToAnywhere(draft.source));

  return (
    <SpaceBetween size="m">
      <AttributeEditor
        items={shownDrafts}
        definition={definition}
        gridLayout={showRuleIds ? GRID_WITH_RULE_IDS : GRID_WITHOUT_RULE_IDS}
        addButtonText="Add rule"
        removeButtonText="Delete"
        removeButtonAriaLabel={(draft) => `${rowPrefix} ${shownDrafts.indexOf(draft) + 1} Delete`}
        empty={empty}
        onAddButtonClick={() => onChange([...drafts, newRuleDraft()])}
        onRemoveButtonClick={({ detail }) =>
          onChange(drafts.filter((_draft, index) => index !== detail.itemIndex))
        }
      />
      {isOpen && !isWarningDismissed && (
        <Alert
          type="warning"
          dismissible
          dismissAriaLabel="Dismiss alert"
          statusIconAriaLabel="Warning"
          onDismiss={() => setIsWarningDismissed(true)}
        >
          {WARNINGS[direction]}
        </Alert>
      )}
    </SpaceBetween>
  );
}
