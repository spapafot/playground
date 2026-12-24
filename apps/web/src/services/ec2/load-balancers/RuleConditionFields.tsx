import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { plural } from '../ec2-format';
import {
  CONDITION_TYPES,
  conditionTypeOf,
  countConditionValues,
  emptyCondition,
  MAX_CONDITION_VALUES,
  type ConditionDraft,
  type ConditionErrors,
  type ConditionField,
  type ConditionValueDraft,
} from './rule-draft';

const VALUE_MATCHING = 'value';
const REGEX_MATCHING = 'regex';
const REGEX_PLACEHOLDER = '^/api/v[0-9]+$';
const REGEX_CONSTRAINT = 'A regular expression of up to 128 characters.';

function replaceAt<Item>(items: readonly Item[], index: number, next: Item): Item[] {
  return items.map((item, other) => (other === index ? next : item));
}

function removeAt<Item>(items: readonly Item[], index: number): Item[] {
  return items.filter((_item, other) => other !== index);
}

function ConditionEditor({
  condition,
  index,
  errors,
  canAddValue,
  onChange,
  onRemove,
}: {
  condition: ConditionDraft;
  index: number;
  errors: ConditionErrors | undefined;
  canAddValue: boolean;
  onChange: (condition: ConditionDraft) => void;
  onRemove: () => void;
}) {
  const type = conditionTypeOf(condition.field);
  const isQueryString = condition.field === 'query-string';
  const changeValue = (valueIndex: number, next: Partial<ConditionValueDraft>) => {
    const current = condition.values[valueIndex] ?? { key: '', value: '' };
    onChange({
      ...condition,
      values: replaceAt(condition.values, valueIndex, { ...current, ...next }),
    });
  };

  return (
    <SpaceBetween size="s">
      <SpaceBetween direction="horizontal" size="xs" alignItems="center">
        <Box variant="h4">{type.label}</Box>
        <Button
          formAction="none"
          variant="inline-link"
          ariaLabel={`Remove condition ${index + 1}, ${type.label}`}
          onClick={onRemove}
        >
          Remove
        </Button>
      </SpaceBetween>
      {condition.field === 'http-header' && (
        <FormField
          label="HTTP header name"
          controlId={`condition-${index}-header`}
          errorText={errors?.headerName}
        >
          <Input
            controlId={`condition-${index}-header`}
            placeholder="User-Agent"
            value={condition.headerName}
            onChange={({ detail }) => onChange({ ...condition, headerName: detail.value })}
          />
        </FormField>
      )}
      {type.hasRegex && (
        <FormField label="Match pattern type">
          <RadioGroup
            ariaLabel={`Match pattern type of condition ${index + 1}, ${type.label}`}
            direction="horizontal"
            value={condition.isRegex ? REGEX_MATCHING : VALUE_MATCHING}
            items={[
              { value: VALUE_MATCHING, label: 'Value matching' },
              { value: REGEX_MATCHING, label: 'Regex matching' },
            ]}
            onChange={({ detail }) =>
              onChange({ ...condition, isRegex: detail.value === REGEX_MATCHING })
            }
          />
        </FormField>
      )}
      <FormField
        label={condition.isRegex ? `${type.label} matches` : `${type.label} is`}
        constraintText={condition.isRegex ? REGEX_CONSTRAINT : type.constraint}
      >
        <SpaceBetween size="xs">
          {condition.values.map((value, valueIndex) => (
            <FormField key={valueIndex} errorText={errors?.values[valueIndex]}>
              <SpaceBetween direction="horizontal" size="xs">
                {isQueryString && (
                  <Input
                    ariaLabel={`${type.label} key ${valueIndex + 1}`}
                    placeholder="key"
                    value={value.key}
                    onChange={({ detail }) => changeValue(valueIndex, { key: detail.value })}
                  />
                )}
                <Input
                  ariaLabel={`${type.label} value ${valueIndex + 1}`}
                  placeholder={condition.isRegex ? REGEX_PLACEHOLDER : type.placeholder}
                  value={value.value}
                  onChange={({ detail }) => changeValue(valueIndex, { value: detail.value })}
                />
                {condition.values.length > 1 && (
                  <Button
                    formAction="none"
                    iconName="close"
                    variant="icon"
                    ariaLabel={`Remove ${type.label} value ${valueIndex + 1}`}
                    onClick={() =>
                      onChange({ ...condition, values: removeAt(condition.values, valueIndex) })
                    }
                  />
                )}
              </SpaceBetween>
            </FormField>
          ))}
          <Button
            formAction="none"
            disabled={!canAddValue}
            ariaLabel={`Add ${type.label} value`}
            onClick={() =>
              onChange({ ...condition, values: [...condition.values, { key: '', value: '' }] })
            }
          >
            Add OR condition value
          </Button>
        </SpaceBetween>
      </FormField>
    </SpaceBetween>
  );
}

/** "Conditions": every one must match, and one value of each is enough. */
export function RuleConditionFields({
  conditions,
  errors,
  errorText,
  onChange,
}: {
  conditions: ConditionDraft[];
  errors: ConditionErrors[];
  errorText: string | undefined;
  onChange: (conditions: ConditionDraft[]) => void;
}) {
  const remaining = MAX_CONDITION_VALUES - countConditionValues(conditions);
  const items = CONDITION_TYPES.map((type) => {
    const isUsed = conditions.some((condition) => condition.field === type.field);
    return {
      id: type.field,
      text: type.label,
      disabled: isUsed && !type.repeats,
      disabledReason: 'A rule can have this condition once.',
    };
  });

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Traffic must match every condition. A condition with several values matches one of them."
        >
          Conditions
        </Header>
      }
    >
      <SpaceBetween size="l">
        {conditions.map((condition, index) => (
          <ConditionEditor
            key={index}
            condition={condition}
            index={index}
            errors={errors[index]}
            canAddValue={remaining > 0}
            onChange={(next) => onChange(replaceAt(conditions, index, next))}
            onRemove={() => onChange(removeAt(conditions, index))}
          />
        ))}
        <FormField
          constraintText={
            remaining > 0
              ? `You can add up to ${plural(remaining, 'more condition value')}.`
              : `A rule can have up to ${MAX_CONDITION_VALUES} condition values.`
          }
          errorText={errorText}
        >
          <ButtonDropdown
            items={items}
            disabled={remaining <= 0}
            onItemClick={({ detail }) =>
              onChange([...conditions, emptyCondition(detail.id as ConditionField)])
            }
          >
            Add condition
          </ButtonDropdown>
        </FormField>
      </SpaceBetween>
    </Container>
  );
}
