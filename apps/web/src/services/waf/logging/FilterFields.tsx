import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { FieldGroup } from '../components/FieldGroup';
import { ValueSelect } from '../components/ValueSelect';
import {
  BEHAVIOR_LABELS,
  type ConditionDraft,
  type FilterDraft,
  type FilterErrors,
  type FilterRequirement,
  type LogBehavior,
  LOGGED_ACTION_LABELS,
  type LoggingDraft,
  NEW_CONDITION,
  NEW_FILTER,
  REQUIREMENT_LABELS,
} from './logging-draft';

const toOptions = (labels: Readonly<Record<string, string>>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

const CONDITION_TYPE_OPTIONS = [
  { value: 'action', label: 'Rule action on request' },
  { value: 'label', label: 'Request has label' },
];

/** `items` with another one in the place of `index`, or without it. */
function withItem<Item>(items: readonly Item[], index: number, item?: Item): Item[] {
  return items.flatMap((current, other) => {
    if (other !== index) return [current];
    return item === undefined ? [] : [item];
  });
}

interface ConditionFieldsProps {
  condition: ConditionDraft;
  position: number;
  errorText: string | undefined;
  onChange: (condition?: ConditionDraft) => void;
}

function ConditionFields({ condition, position, errorText, onChange }: ConditionFieldsProps) {
  const { type, value } = condition;
  return (
    <SpaceBetween size="xs">
      {type === 'other' ? (
        <Box>This form can&apos;t show the condition {value}. It stays as it is.</Box>
      ) : (
        <Grid gridDefinition={[{ colspan: 6 }, { colspan: 6 }]}>
          <ValueSelect
            label="Condition type"
            value={type}
            options={CONDITION_TYPE_OPTIONS}
            onChange={(newType) =>
              onChange(
                newType === 'label' ? { type: 'label', value: '', stored: {} } : NEW_CONDITION,
              )
            }
          />
          {type === 'action' ? (
            <ValueSelect
              label="Condition value"
              value={value}
              options={toOptions(LOGGED_ACTION_LABELS)}
              onChange={(action) => onChange({ ...condition, value: action })}
            />
          ) : (
            <FormField label="Condition value" errorText={errorText}>
              <Input
                value={value}
                placeholder="shop:risky"
                onChange={({ detail }) => onChange({ ...condition, value: detail.value })}
              />
            </FormField>
          )}
        </Grid>
      )}
      <Button
        variant="inline-link"
        formAction="none"
        ariaLabel={`Remove condition ${position}`}
        onClick={() => onChange()}
      >
        Remove condition
      </Button>
    </SpaceBetween>
  );
}

interface FilterFieldsProps {
  filter: FilterDraft;
  position: number;
  errors: FilterErrors | undefined;
  onChange: (filter?: FilterDraft) => void;
}

function OneFilterFields({ filter, position, errors, onChange }: FilterFieldsProps) {
  const { conditions } = filter;
  const changeConditions = (changed: ConditionDraft[]) =>
    onChange({ ...filter, conditions: changed });
  return (
    <FieldGroup label={`Filter ${position}`} errorText={errors?.conditions}>
      <SpaceBetween size="m">
        <ValueSelect
          label="Filter requirement"
          value={filter.requirement}
          options={toOptions(REQUIREMENT_LABELS)}
          onChange={(requirement) =>
            onChange({ ...filter, requirement: requirement as FilterRequirement })
          }
        />
        {conditions.map((condition, index) => (
          // The conditions have no identity but their position
          <ConditionFields
            key={index}
            condition={condition}
            position={index + 1}
            errorText={errors?.values[index]}
            onChange={(changed) => changeConditions(withItem(conditions, index, changed))}
          />
        ))}
        <Button
          iconName="add-plus"
          formAction="none"
          onClick={() => changeConditions([...conditions, NEW_CONDITION])}
        >
          Add condition
        </Button>
        <ValueSelect
          label="Filter behavior"
          value={filter.behavior}
          options={toOptions(BEHAVIOR_LABELS)}
          onChange={(behavior) => onChange({ ...filter, behavior: behavior as LogBehavior })}
        />
        <Button
          formAction="none"
          ariaLabel={`Remove filter ${position}`}
          onClick={() => onChange()}
        >
          Remove filter
        </Button>
      </SpaceBetween>
    </FieldGroup>
  );
}

interface LogFilterFieldsProps {
  draft: LoggingDraft;
  errors: readonly FilterErrors[] | undefined;
  onChange: (changes: Partial<LoggingDraft>) => void;
}

/** Which requests are logged. */
export function FilterFields({ draft, errors, onChange }: LogFilterFieldsProps) {
  const { filters, defaultBehavior } = draft;
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Add filters to control which web requests are logged. If you add multiple filters, AWS WAF evaluates them starting from the top."
        >
          Filter logs
        </Header>
      }
    >
      <SpaceBetween size="l">
        {filters.length === 0 && <Box color="text-status-inactive">No filters added</Box>}
        {filters.map((filter, index) => (
          <OneFilterFields
            key={index}
            filter={filter}
            position={index + 1}
            errors={errors?.[index]}
            onChange={(changed) => onChange({ filters: withItem(filters, index, changed) })}
          />
        ))}
        <Button
          iconName="add-plus"
          formAction="none"
          onClick={() => onChange({ filters: [...filters, NEW_FILTER] })}
        >
          Add filter
        </Button>
        {filters.length > 0 && (
          <ValueSelect
            label="Default logging behavior"
            description="What happens with the requests that match no filter."
            value={defaultBehavior}
            options={toOptions(BEHAVIOR_LABELS)}
            onChange={(behavior) => onChange({ defaultBehavior: behavior as LogBehavior })}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}
