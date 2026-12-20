import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { ALARM_STATE_DISPLAY, ALARM_STATES } from '../alarm-format';
import type { AlarmState } from '../alarms-types';
import {
  buildRule,
  createCondition,
  parseRule,
  type CompositeAlarmErrors,
  type CompositeAlarmValues,
  type RuleCondition,
  type RuleMode,
  type RuleOperator,
} from './composite-alarm-model';

/** An alarm rule names at most 100 alarms. */
const MAX_CONDITIONS = 100;
const IS = 'is';
const IS_NOT = 'is-not';

const STATE_OPTIONS: SelectProps.Option[] = ALARM_STATES.map((state) => ({
  value: state,
  label: ALARM_STATE_DISPLAY[state].label,
}));
const IS_OPTION: SelectProps.Option = { value: IS, label: 'is' };
const IS_NOT_OPTION: SelectProps.Option = { value: IS_NOT, label: 'is not' };
const NEGATION_OPTIONS: SelectProps.Option[] = [IS_OPTION, IS_NOT_OPTION];
const OPERATOR_OPTIONS: SelectProps.Option[] = [
  { value: 'OR', label: 'Any condition (OR)' },
  { value: 'AND', label: 'All conditions (AND)' },
];

interface RuleEditorProps {
  values: CompositeAlarmValues;
  errors: CompositeAlarmErrors;
  /** The alarms a condition can name: every alarm but the one being edited. */
  alarmNames: readonly string[];
  alarmsLoading: boolean;
  onChange: (changes: Partial<CompositeAlarmValues>) => void;
}

/**
 * The composite alarm's rule (built without a capture): conditions on other alarms joined by
 * AND or OR, or the rule as text for parentheses, TRUE and FALSE and mixed operators.
 */
export function RuleEditor({
  values,
  errors,
  alarmNames,
  alarmsLoading,
  onChange,
}: RuleEditorProps) {
  const [modeError, setModeError] = useState<string | null>(null);
  const alarmOptions: SelectProps.Option[] = alarmNames.map((name) => ({
    value: name,
    label: name,
  }));

  function updateCondition(index: number, changes: Partial<RuleCondition>): void {
    onChange({
      conditions: values.conditions.map((condition, conditionIndex) =>
        conditionIndex === index ? { ...condition, ...changes } : condition,
      ),
    });
  }

  function switchMode(mode: RuleMode): void {
    setModeError(null);
    if (mode === 'editor') {
      onChange({ ruleMode: mode, ruleText: buildRule(values.conditions, values.operator) });
      return;
    }
    const parsed = values.ruleText.trim() ? parseRule(values.ruleText) : null;
    if (values.ruleText.trim() && !parsed) {
      setModeError(
        'The rule builder shows conditions joined by one operator, without parentheses, TRUE or FALSE. Keep editing this rule as text.',
      );
      return;
    }
    onChange({ ruleMode: mode, ...(parsed ?? {}) });
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="The composite alarm goes into ALARM when its rule is true. The rule names other alarms and their states."
        >
          Conditions
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField errorText={modeError}>
          <SegmentedControl
            selectedId={values.ruleMode}
            label="Rule input"
            options={[
              { id: 'builder', text: 'Rule builder' },
              { id: 'editor', text: 'Rule editor' },
            ]}
            onChange={({ detail }) => switchMode(detail.selectedId as RuleMode)}
          />
        </FormField>
        {values.ruleMode === 'builder' ? (
          <SpaceBetween size="m">
            <FormField label="The composite alarm is in alarm when">
              <Select
                selectedOption={
                  OPERATOR_OPTIONS.find((option) => option.value === values.operator) ?? null
                }
                options={OPERATOR_OPTIONS}
                ariaLabel="Combine conditions"
                onChange={({ detail }) =>
                  onChange({ operator: detail.selectedOption.value as RuleOperator })
                }
              />
            </FormField>
            <FormField errorText={errors.rule}>
              <AttributeEditor
                items={values.conditions}
                addButtonText="Add condition"
                removeButtonText="Remove"
                disableAddButton={values.conditions.length >= MAX_CONDITIONS}
                empty="No conditions."
                definition={[
                  {
                    label: 'Alarm',
                    control: (condition, index) => (
                      <Select
                        selectedOption={
                          condition.alarmName
                            ? { value: condition.alarmName, label: condition.alarmName }
                            : null
                        }
                        options={alarmOptions}
                        placeholder="Choose an alarm"
                        filteringType="auto"
                        statusType={alarmsLoading ? 'loading' : 'finished'}
                        loadingText="Loading alarms"
                        empty="No other alarms. Create a metric alarm first."
                        ariaLabel={`Condition ${index + 1}: alarm`}
                        onChange={({ detail }) =>
                          updateCondition(index, { alarmName: detail.selectedOption.value ?? '' })
                        }
                      />
                    ),
                    errorText: (_condition, index) => errors.conditions?.[index],
                  },
                  {
                    label: 'Condition',
                    control: (condition, index) => (
                      <Select
                        selectedOption={condition.negated ? IS_NOT_OPTION : IS_OPTION}
                        options={NEGATION_OPTIONS}
                        ariaLabel={`Condition ${index + 1}: is or is not`}
                        onChange={({ detail }) =>
                          updateCondition(index, {
                            negated: detail.selectedOption.value === IS_NOT,
                          })
                        }
                      />
                    ),
                  },
                  {
                    label: 'State',
                    control: (condition, index) => (
                      <Select
                        selectedOption={
                          STATE_OPTIONS.find((option) => option.value === condition.state) ?? null
                        }
                        options={STATE_OPTIONS}
                        ariaLabel={`Condition ${index + 1}: state`}
                        onChange={({ detail }) =>
                          updateCondition(index, {
                            state: detail.selectedOption.value as AlarmState,
                          })
                        }
                      />
                    ),
                  },
                ]}
                onAddButtonClick={() =>
                  onChange({ conditions: [...values.conditions, createCondition()] })
                }
                onRemoveButtonClick={({ detail }) =>
                  onChange({
                    conditions: values.conditions.filter(
                      (_condition, index) => index !== detail.itemIndex,
                    ),
                  })
                }
              />
            </FormField>
          </SpaceBetween>
        ) : (
          <FormField
            label="Alarm rule"
            description='Use ALARM("name"), OK("name") and INSUFFICIENT_DATA("name") with AND, OR, NOT and parentheses. TRUE and FALSE also work.'
            constraintText="Up to 10,240 characters. Alarm names or ARNs."
            errorText={errors.rule}
          >
            <Textarea
              value={values.ruleText}
              rows={6}
              ariaLabel="Alarm rule"
              placeholder='ALARM("cpu-high") AND NOT ALARM("deployment-in-progress")'
              onChange={({ detail }) => onChange({ ruleText: detail.value })}
            />
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}
