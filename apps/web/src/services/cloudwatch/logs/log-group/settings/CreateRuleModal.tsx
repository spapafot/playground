import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications } from '../../../../../shell/notifications';
import { useCreateContributorInsightsRule } from './log-settings-queries';
import { RULE_FILTER_OPERATORS, type RuleFilterOperator } from './log-settings-types';
import {
  emptyRuleDraft,
  type FilterDraft,
  MAX_RULE_FILTERS,
  MAX_RULE_KEYS,
  type RuleDraft,
  type RuleErrors,
  ruleErrors,
  toRuleInput,
} from './rule-form';

const RULE_EXISTS_CODE = 'ResourceAlreadyExistsException';
const OPERATOR_OPTIONS = RULE_FILTER_OPERATORS.map((operator) => ({
  value: operator,
  label: operator,
}));

interface CreateRuleModalProps {
  logGroupName: string;
  onDismiss: () => void;
}

/** Built without a capture: the console's rule wizard for one log group, as one dialog. */
export function CreateRuleModal({ logGroupName, onDismiss }: CreateRuleModalProps) {
  const { notify } = useNotifications();
  const create = useCreateContributorInsightsRule();
  const [draft, setDraft] = useState<RuleDraft>(emptyRuleDraft);
  const [errors, setErrors] = useState<RuleErrors>({});
  const [formError, setFormError] = useState<string | undefined>();

  function change(changes: Partial<RuleDraft>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  function changeFilter(index: number, changes: Partial<FilterDraft>): void {
    change({
      filters: draft.filters.map((filter, position) =>
        position === index ? { ...filter, ...changes } : filter,
      ),
    });
  }

  function submit(): void {
    const found = ruleErrors(draft);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setFormError(undefined);
    create.mutate(toRuleInput(draft, logGroupName), {
      onSuccess: (rule) => {
        notify({ type: 'success', content: `Contributor Insights rule ${rule.name} was created.` });
        onDismiss();
      },
      onError: (error) => {
        if (error.code === RULE_EXISTS_CODE) {
          setErrors({ name: 'A rule with this name already exists.' });
          return;
        }
        setFormError(error.message);
      },
    });
  }

  return (
    <Modal
      visible
      size="large"
      header="Create rule"
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={onDismiss}>Cancel</Button>
            <Button variant="primary" loading={create.isPending} onClick={submit}>
              Create rule
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <Form errorText={formError}>
        <SpaceBetween size="l">
          <FormField label="Rule name" errorText={errors.name}>
            <Input value={draft.name} onChange={({ detail }) => change({ name: detail.value })} />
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
          <Checkbox
            checked={draft.enabled}
            onChange={({ detail }) => change({ enabled: detail.checked })}
          >
            Create rule in enabled state
          </Checkbox>
        </SpaceBetween>
      </Form>
    </Modal>
  );
}
