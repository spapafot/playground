import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup, { type RadioGroupProps } from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type {
  AmbiguousRoleResolution,
  ProviderKind,
  RoleOption,
  RuleMatchType,
} from '../identity-pool-types';
import { useRoleOptions } from '../identity-pools-queries';
import {
  EMPTY_RULE,
  MAX_RULES,
  type RoleSettingsValues,
  type RuleDraft,
  type RuleErrors,
} from '../provider-form';
import { roleNameOf } from '../role-form';
import {
  MATCH_TYPE_LABELS,
  ROLE_RESOLUTION_LABELS,
  ROLE_SELECTION_LABELS,
} from '../provider-labels';

const MATCH_TYPE_OPTIONS = Object.entries(MATCH_TYPE_LABELS).map(([value, label]) => ({
  value,
  label,
}));
const ROLE_RESOLUTION_ITEMS = Object.entries(ROLE_RESOLUTION_LABELS).map(([value, label]) => ({
  value,
  label,
}));

/** Only a user pool puts the role of a group in its tokens. */
function roleSelectionItems(kind: ProviderKind): RadioGroupProps.RadioButtonDefinition[] {
  return Object.entries(ROLE_SELECTION_LABELS)
    .filter(([value]) => value !== 'Token' || kind === 'cognito')
    .map(([value, label]) => ({ value, label }));
}

function toRoleSelectOption(role: RoleOption): SelectProps.Option {
  return { value: role.arn, label: role.roleName };
}

interface RulesEditorProps {
  rules: RuleDraft[];
  errors: readonly RuleErrors[];
  onChange: (rules: RuleDraft[]) => void;
}

function RulesEditor({ rules, errors, onChange }: RulesEditorProps) {
  const roles = useRoleOptions();
  const remainingRules = MAX_RULES - rules.length;

  function change(index: number, changes: Partial<RuleDraft>): void {
    onChange(rules.map((rule, other) => (other === index ? { ...rule, ...changes } : rule)));
  }

  return (
    <AttributeEditor
      items={rules}
      addButtonText="Add another"
      removeButtonText="Remove"
      isItemRemovable={() => rules.length > 1}
      disableAddButton={remainingRules <= 0}
      additionalInfo={`You can add ${remainingRules} more ${remainingRules === 1 ? 'rule' : 'rules'}`}
      onAddButtonClick={() => onChange([...rules, EMPTY_RULE])}
      onRemoveButtonClick={({ detail }) =>
        onChange(rules.filter((_rule, index) => index !== detail.itemIndex))
      }
      definition={[
        {
          label: 'Claim',
          constraintText: 'Claim must be 64 characters or fewer',
          errorText: (_rule, index) => errors[index]?.claim,
          control: (rule, index) => (
            <Input
              value={rule.claim}
              onChange={({ detail }) => change(index, { claim: detail.value })}
            />
          ),
        },
        {
          label: 'Operator',
          control: (rule, index) => (
            <Select
              selectedOption={{ value: rule.matchType, label: MATCH_TYPE_LABELS[rule.matchType] }}
              options={MATCH_TYPE_OPTIONS}
              onChange={({ detail }) =>
                change(index, { matchType: detail.selectedOption.value as RuleMatchType })
              }
            />
          ),
        },
        {
          label: 'Value',
          constraintText: 'Value must be 128 characters or fewer',
          errorText: (_rule, index) => errors[index]?.value,
          control: (rule, index) => (
            <Input
              value={rule.value}
              onChange={({ detail }) => change(index, { value: detail.value })}
            />
          ),
        },
        {
          label: 'Role',
          errorText: (_rule, index) => errors[index]?.roleArn,
          control: (rule, index) => (
            <Select
              selectedOption={
                rule.roleArn ? { value: rule.roleArn, label: roleNameOf(rule.roleArn) } : null
              }
              options={(roles.data ?? []).map(toRoleSelectOption)}
              filteringType="auto"
              expandToViewport
              statusType={roles.isPending ? 'loading' : roles.error ? 'error' : 'finished'}
              loadingText="Loading roles"
              errorText={
                roles.error ? `Failed to load the roles: ${roles.error.message}` : undefined
              }
              recoveryText="Retry"
              onLoadItems={() => {
                if (roles.error) void roles.refetch();
              }}
              empty="No roles"
              onChange={({ detail }) =>
                change(index, { roleArn: detail.selectedOption.value ?? '' })
              }
            />
          ),
        },
      ]}
    />
  );
}

interface RoleSettingsFieldsProps {
  kind: ProviderKind;
  values: RoleSettingsValues;
  errors: readonly RuleErrors[];
  onChange: (values: RoleSettingsValues) => void;
}

/** "Role settings" of one identity provider, without the heading. */
export function RoleSettingsFields({ kind, values, errors, onChange }: RoleSettingsFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="Role selection">
        <RadioGroup
          value={values.selection}
          items={roleSelectionItems(kind)}
          onChange={({ detail }) =>
            onChange({ ...values, selection: detail.value as RoleSettingsValues['selection'] })
          }
        />
      </FormField>
      {values.selection === 'Rules' && (
        <FormField
          label="Role assignment"
          description={
            <>
              When Amazon Cognito assigns a role to your user, it evaluates the rules you enter in
              order, starting from the top. To reorder your role-assignment rules, remove and re-add
              rules or adjust the order in a <Box variant="code">SetIdentityPoolRoles</Box> API
              request.
            </>
          }
          stretch
        >
          <RulesEditor
            rules={values.rules}
            errors={errors}
            onChange={(rules) => onChange({ ...values, rules })}
          />
        </FormField>
      )}
      {values.selection !== 'Default' && (
        <FormField label="Role resolution">
          <RadioGroup
            value={values.ambiguousRoleResolution}
            items={ROLE_RESOLUTION_ITEMS}
            onChange={({ detail }) =>
              onChange({
                ...values,
                ambiguousRoleResolution: detail.value as AmbiguousRoleResolution,
              })
            }
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}
