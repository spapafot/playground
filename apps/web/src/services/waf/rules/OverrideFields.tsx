import Box from '@cloudscape-design/components/box';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Checkbox from '@cloudscape-design/components/checkbox';
import List from '@cloudscape-design/components/list';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { ACTION_LABELS, type ActionType } from './action-draft';
import { type ActionOverride, withOverride } from './group-draft';

const ACTIONS = Object.entries(ACTION_LABELS) as [ActionType, string][];
const OWN_ACTION = 'own';

/** A rule of the group with the action that it has there; null when it is not known. */
export interface GroupRule {
  name: string;
  action: string | null;
}

interface OverrideFieldsProps {
  rules: readonly GroupRule[];
  isLoading: boolean;
  isCountOnly: boolean;
  overrides: readonly ActionOverride[];
  onChange: (changes: { isCountOnly?: boolean; overrides?: ActionOverride[] }) => void;
}

/** The rule's own action first, then the others that it can be overridden with. */
function toActionOptions(own: string | null, override: ActionType | undefined) {
  const others = ACTIONS.filter(([type]) => type !== own || type === override);
  const ownLabel = own && (ACTION_LABELS[own as ActionType] ?? own);
  return [
    { value: OWN_ACTION, label: ownLabel ?? 'Own action', description: 'As in the rule group' },
    ...others.map(([value, label]) => ({ value, label, description: 'Override' })),
  ];
}

/** Other actions for the rules of a group, all together or one by one. */
export function OverrideFields({
  rules,
  isLoading,
  isCountOnly,
  overrides,
  onChange,
}: OverrideFieldsProps) {
  // An override can be for a rule that this version of the group doesn't have
  const otherRules = overrides
    .filter(({ ruleName }) => !rules.some(({ name }) => name === ruleName))
    .map(({ ruleName }): GroupRule => ({ name: ruleName, action: null }));
  const shownRules = [...rules, ...otherRules];

  function overrideAll(actionId: string): void {
    const action = ACTIONS.find(([type]) => type === actionId)?.[0];
    onChange({
      overrides: action ? shownRules.map(({ name }) => ({ ruleName: name, action })) : [],
    });
  }

  return (
    <SpaceBetween size="m">
      <Checkbox
        checked={isCountOnly}
        description="This changes the rule group action to Count mode but keeps all individual rule actions unchanged."
        onChange={({ detail }) => onChange({ isCountOnly: detail.checked })}
      >
        Override rule group
      </Checkbox>
      <ButtonDropdown
        disabled={shownRules.length === 0}
        items={[
          ...ACTIONS.map(([id, text]) => ({ id, text })),
          { id: OWN_ACTION, text: 'Remove all overrides' },
        ]}
        onItemClick={({ detail }) => overrideAll(detail.id)}
      >
        Override all rule actions
      </ButtonDropdown>
      {isLoading && <Box color="text-status-inactive">Loading the rules of the group</Box>}
      <List
        ariaLabel="Rules of the group"
        items={shownRules}
        renderItem={({ name, action }) => {
          const override = overrides.find(({ ruleName }) => ruleName === name);
          const options = toActionOptions(action, override?.action);
          return {
            id: name,
            content: name,
            actions: (
              <Select
                ariaLabel={`Action of ${name}`}
                selectedOption={
                  options.find(({ value }) => value === (override?.action ?? OWN_ACTION)) ?? null
                }
                options={options}
                onChange={({ detail }) => {
                  const chosen = ACTIONS.find(([type]) => type === detail.selectedOption.value);
                  onChange({ overrides: withOverride(overrides, name, chosen?.[0] ?? null) });
                }}
              />
            ),
          };
        }}
      />
    </SpaceBetween>
  );
}
