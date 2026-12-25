import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import Multiselect from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { freshData } from '../../../../../api/fresh-data';
import { useEditForm } from '../../../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../../../components/ChangedFieldsAlert';
import { LoadingState } from '../../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../../shell/notifications';
import { isSameValue } from '../../../../../utils/changed-fields';
import { useLogGroups } from '../../logs-queries';
import {
  logSettingsQueryKeys,
  useContributorInsightsRule,
  useSaveContributorInsightsRule,
} from './log-settings-queries';
import {
  type ContributorInsightsRule,
  RULE_FILTER_OPERATORS,
  type RuleFilterOperator,
} from './log-settings-types';
import {
  describeRule,
  draftFromRule,
  emptyRuleDraft,
  type FilterDraft,
  MAX_RULE_FILTERS,
  MAX_RULE_KEYS,
  MAX_RULE_LOG_GROUPS,
  reapplyRuleEdits,
  type RuleDraft,
  type RuleErrors,
  ruleEditErrors,
  ruleErrors,
  ruleSettings,
  toRuleInput,
} from './rule-form';

const RULE_EXISTS_CODE = 'ResourceAlreadyExistsException';
const OPERATOR_OPTIONS = RULE_FILTER_OPERATORS.map((operator) => ({
  value: operator,
  label: operator,
}));

interface CreateRuleModalProps {
  /** The log group that a new rule starts with. */
  logGroupName: string;
  onDismiss: () => void;
}

interface EditRuleModalProps {
  ruleName: string;
  onDismiss: () => void;
}

/** Create rule, for the log group whose tab is open. */
export function CreateRuleModal({ logGroupName, onDismiss }: CreateRuleModalProps) {
  return <RuleModal initialDraft={emptyRuleDraft(logGroupName)} onDismiss={onDismiss} />;
}

/** Edit rule. Reads the rule first, so the form starts from what is stored now. */
export function EditRuleModal({ ruleName, onDismiss }: EditRuleModalProps) {
  const query = useContributorInsightsRule(ruleName);
  const { error, refetch } = query;
  const rule = freshData(query);
  if (rule) {
    return <RuleModal initialDraft={draftFromRule(rule)} rule={rule} onDismiss={onDismiss} />;
  }
  return (
    <Modal
      visible
      size="large"
      header={`Edit rule ${ruleName}`}
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
    >
      {error ? (
        <ResourceErrorAlert error={error} resourceLabel="rule" onRetry={() => void refetch()} />
      ) : (
        <LoadingState text="Loading rule" />
      )}
    </Modal>
  );
}

interface RuleModalProps {
  initialDraft: RuleDraft;
  /** The rule to edit; without it the dialog creates one. */
  rule?: ContributorInsightsRule;
  onDismiss: () => void;
}

/**
 * Built without a capture: the console's rule wizard as one dialog. A rule can cover up to 20
 * log groups; editing keeps the name and the rule's state.
 */
function RuleModal({ initialDraft, rule, onDismiss }: RuleModalProps) {
  const { notify } = useNotifications();
  const form = useEditForm(
    logSettingsQueryKeys.contributorInsightsRule(rule?.name ?? ''),
    rule,
    (current) => (current ? draftFromRule(current) : initialDraft),
    { reapply: reapplyRuleEdits, describe: describeRule },
  );
  const { state: opened, values: draft, change } = form;
  const save = useSaveContributorInsightsRule(opened);
  const logGroups = useLogGroups();
  const groupOptions = [
    ...new Set([...draft.logGroupNames, ...(logGroups.data ?? []).map((group) => group.name)]),
  ].map((name) => ({ value: name, label: name }));
  const [errors, setErrors] = useState<RuleErrors>({});
  const [formError, setFormError] = useState<string | undefined>();

  function changeFilter(index: number, changes: Partial<FilterDraft>): void {
    change({
      filters: draft.filters.map((filter, position) =>
        position === index ? { ...filter, ...changes } : filter,
      ),
    });
  }

  function submit(): void {
    const found = opened ? ruleEditErrors(draft, form.opened) : ruleErrors(draft);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setFormError(undefined);
    const { name, ...settings } = toRuleInput(draft, opened);
    if (opened && isSameValue(settings, ruleSettings(opened))) {
      onDismiss();
      return;
    }
    save.mutate(
      { name, ...settings },
      {
        onSuccess: (saved) => {
          const action = rule ? 'saved' : 'created';
          notify({
            type: 'success',
            content: `Contributor Insights rule ${saved.name} was ${action}.`,
          });
          onDismiss();
        },
        onError: (error) => {
          if (error.code === RULE_EXISTS_CODE) {
            setErrors({ name: 'A rule with this name already exists.' });
            return;
          }
          if (!form.reloadAfter(error)) setFormError(error.message);
        },
      },
    );
  }

  return (
    <Modal
      visible
      size="large"
      header={rule ? `Edit rule ${rule.name}` : 'Create rule'}
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={onDismiss}>Cancel</Button>
            <Button variant="primary" loading={save.isPending} onClick={submit}>
              {rule ? 'Save changes' : 'Create rule'}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <Form errorText={formError}>
        <SpaceBetween size="l">
          <FormField label="Rule name" errorText={errors.name}>
            <Input
              value={draft.name}
              disabled={rule !== undefined}
              onChange={({ detail }) => change({ name: detail.value })}
            />
          </FormField>
          <FormField
            label="Log groups"
            description={`The log groups the rule evaluates, up to ${MAX_RULE_LOG_GROUPS}.`}
            errorText={errors.logGroupNames}
          >
            <Multiselect
              selectedOptions={groupOptions.filter((option) =>
                draft.logGroupNames.includes(option.value),
              )}
              options={groupOptions}
              filteringType="auto"
              placeholder="Choose log groups"
              statusType={logGroups.isPending ? 'loading' : 'finished'}
              loadingText="Loading log groups"
              onChange={({ detail }) =>
                change({
                  logGroupNames: detail.selectedOptions.map((option) => option.value ?? ''),
                })
              }
            />
          </FormField>
          <FormField label="Log format">
            <RadioGroup
              value={draft.logFormat}
              items={[
                { value: 'JSON', label: 'JSON' },
                { value: 'CLF', label: 'Common Log Format (CLF)' },
              ]}
              onChange={({ detail }) =>
                change({ logFormat: detail.value as RuleDraft['logFormat'] })
              }
            />
          </FormField>
          <FormField
            label="Keys"
            description={`The fields contributors are grouped by, up to ${MAX_RULE_KEYS}. For JSON logs, a path such as $.user.`}
            errorText={errors.keys}
          >
            <AttributeEditor
              items={draft.keys}
              addButtonText="Add key"
              removeButtonText="Remove"
              disableAddButton={draft.keys.length >= MAX_RULE_KEYS}
              onAddButtonClick={() => change({ keys: [...draft.keys, ''] })}
              onRemoveButtonClick={({ detail }) =>
                change({ keys: draft.keys.filter((_key, index) => index !== detail.itemIndex) })
              }
              definition={[
                {
                  label: 'Key',
                  control: (key, index) => (
                    <Input
                      value={key}
                      ariaLabel={`Key ${index + 1}`}
                      onChange={({ detail }) =>
                        change({
                          keys: draft.keys.map((item, position) =>
                            position === index ? detail.value : item,
                          ),
                        })
                      }
                    />
                  ),
                },
              ]}
            />
          </FormField>
          <FormField label="Aggregate on">
            <RadioGroup
              value={draft.aggregateOn}
              items={[
                { value: 'Count', label: 'Count', description: 'The number of log events.' },
                { value: 'Sum', label: 'Sum', description: 'The sum of a field of the events.' },
              ]}
              onChange={({ detail }) =>
                change({ aggregateOn: detail.value as RuleDraft['aggregateOn'] })
              }
            />
          </FormField>
          {draft.aggregateOn === 'Sum' && (
            <FormField label="Value field" errorText={errors.valueField}>
              <Input
                value={draft.valueField}
                placeholder="$.bytes"
                onChange={({ detail }) => change({ valueField: detail.value })}
              />
            </FormField>
          )}
          <FormField
            label="Filters - optional"
            description="Only the log events that pass every filter count. Separate several values with commas."
            errorText={errors.filters}
          >
            <AttributeEditor
              items={draft.filters}
              addButtonText="Add filter"
              removeButtonText="Remove"
              empty="No filters."
              disableAddButton={draft.filters.length >= MAX_RULE_FILTERS}
              onAddButtonClick={() =>
                change({ filters: [...draft.filters, { match: '', operator: 'In', values: '' }] })
              }
              onRemoveButtonClick={({ detail }) =>
                change({
                  filters: draft.filters.filter((_filter, index) => index !== detail.itemIndex),
                })
              }
              definition={[
                {
                  label: 'Match',
                  control: (filter, index) => (
                    <Input
                      value={filter.match}
                      ariaLabel={`Filter field ${index + 1}`}
                      onChange={({ detail }) => changeFilter(index, { match: detail.value })}
                    />
                  ),
                },
                {
                  label: 'Condition',
                  control: (filter, index) => (
                    <Select
                      ariaLabel={`Filter condition ${index + 1}`}
                      selectedOption={{ value: filter.operator, label: filter.operator }}
                      options={OPERATOR_OPTIONS}
                      onChange={({ detail }) =>
                        changeFilter(index, {
                          operator: detail.selectedOption.value as RuleFilterOperator,
                          values: detail.selectedOption.value === 'IsPresent' ? 'true' : '',
                        })
                      }
                    />
                  ),
                },
                {
                  label: 'Values',
                  control: (filter, index) =>
                    filter.operator === 'IsPresent' ? (
                      <Select
                        ariaLabel={`Filter value ${index + 1}`}
                        selectedOption={{ value: filter.values, label: filter.values }}
                        options={[
                          { value: 'true', label: 'true' },
                          { value: 'false', label: 'false' },
                        ]}
                        onChange={({ detail }) =>
                          changeFilter(index, { values: detail.selectedOption.value ?? 'true' })
                        }
                      />
                    ) : (
                      <Input
                        value={filter.values}
                        ariaLabel={`Filter value ${index + 1}`}
                        onChange={({ detail }) => changeFilter(index, { values: detail.value })}
                      />
                    ),
                },
              ]}
            />
          </FormField>
          {rule === undefined && (
            <Checkbox
              checked={draft.enabled}
              onChange={({ detail }) => change({ enabled: detail.checked })}
            >
              Create rule in enabled state
            </Checkbox>
          )}
          {form.hasChanged && <ChangedFieldsAlert setting="The rule" replaced={form.replaced} />}
        </SpaceBetween>
      </Form>
    </Modal>
  );
}
