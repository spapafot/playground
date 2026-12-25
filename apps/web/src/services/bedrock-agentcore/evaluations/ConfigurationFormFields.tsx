import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { ServiceRoleField } from '../components/ServiceRoleField';
import {
  type ConfigurationFormErrors,
  type ConfigurationFormValues,
  EMPTY_FILTER,
  EVALUATORS_CONSTRAINT,
  type FilterRow,
  type FilterValueType,
  type LogGroupChoice,
  MAX_FILTERS,
} from './configuration-form';
import { FILTER_OPERATOR_LABELS, formatOtherSettings } from './evaluations-format';
import type { EvaluationConfiguration, FilterOperator } from './evaluations-types';
import { EvaluatorsField } from './EvaluatorsField';
import { NAME_CONSTRAINT } from './evaluator-form';

const LOG_GROUP_ROWS = 3;

const OPERATOR_OPTIONS = Object.entries(FILTER_OPERATOR_LABELS).map(([value, label]) => ({
  value,
  label,
}));
const VALUE_TYPE_OPTIONS: { value: FilterValueType; label: string }[] = [
  { value: 'TEXT', label: 'Text' },
  { value: 'NUMBER', label: 'Number' },
  { value: 'BOOLEAN', label: 'True or false' },
];
const BOOLEAN_OPTIONS = [
  { value: 'true', label: 'true' },
  { value: 'false', label: 'false' },
];

function optionalLabel(label: string) {
  return (
    <>
      {label} - <i>optional</i>
    </>
  );
}

interface FieldsProps {
  values: ConfigurationFormValues;
  /** Null until the first submit. */
  errors: ConfigurationFormErrors | null;
  onChange: (changes: Partial<ConfigurationFormValues>) => void;
}

function DataSourceFields({ values, errors, onChange }: FieldsProps) {
  const hasNames = values.logGroupChoice === 'NAMES';
  return (
    <SpaceBetween size="l">
      <FormField
        label="Service name"
        description="The name of the agent in its traces, for example <agent name>.DEFAULT."
        errorText={errors?.serviceName}
      >
        <Input
          value={values.serviceName}
          placeholder="<agent name>.DEFAULT"
          onChange={({ detail }) => onChange({ serviceName: detail.value })}
        />
      </FormField>
      <FormField label="Log groups">
        <RadioGroup
          ariaLabel="Log groups"
          value={values.logGroupChoice}
          onChange={({ detail }) => onChange({ logGroupChoice: detail.value as LogGroupChoice })}
          items={[
            { value: 'NAMES', label: 'Names' },
            {
              value: 'PREFIXES',
              label: 'Name prefixes',
              description: 'Every log group whose name starts with one of them.',
            },
          ]}
        />
      </FormField>
      <FormField
        label={hasNames ? 'Log group names' : 'Log group name prefixes'}
        constraintText="Enter one per line."
        errorText={errors?.logGroups}
      >
        <Textarea
          value={values.logGroups}
          rows={LOG_GROUP_ROWS}
          placeholder={
            hasNames
              ? '/aws/bedrock-agentcore/runtimes/<runtime id>'
              : '/aws/bedrock-agentcore/runtimes/'
          }
          onChange={({ detail }) => onChange({ logGroups: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

function FiltersField({ values, errors, onChange }: FieldsProps) {
  const { filters } = values;

  function changeFilter(index: number, changes: Partial<FilterRow>): void {
    onChange({
      filters: filters.map((filter, filterIndex) =>
        filterIndex === index ? { ...filter, ...changes } : filter,
      ),
    });
  }

  function changeValueType(index: number, valueType: FilterValueType): void {
    changeFilter(index, { valueType, value: valueType === 'BOOLEAN' ? 'true' : '' });
  }

  return (
    <FormField
      label={optionalLabel('Filters')}
      description="Only traces that match every filter are evaluated."
      stretch
    >
      <AttributeEditor
        items={filters}
        addButtonText="Add filter"
        removeButtonText="Remove"
        removeButtonAriaLabel={({ key }) => `Remove filter ${key}`.trim()}
        disableAddButton={filters.length >= MAX_FILTERS}
        additionalInfo={`Up to ${MAX_FILTERS} filters.`}
        empty="No filters."
        definition={[
          {
            label: 'Key',
            control: (filter, index) => (
              <Input
                value={filter.key}
                placeholder="Enter key"
                onChange={({ detail }) => changeFilter(index, { key: detail.value })}
              />
            ),
            errorText: (_filter, index) => errors?.filters?.[index]?.key,
          },
          {
            label: 'Operator',
            control: (filter, index) => (
              <Select
                selectedOption={
                  OPERATOR_OPTIONS.find(({ value }) => value === filter.operator) ?? null
                }
                options={OPERATOR_OPTIONS}
                onChange={({ detail }) =>
                  changeFilter(index, { operator: detail.selectedOption.value as FilterOperator })
                }
              />
            ),
          },
          {
            label: 'Value type',
            control: (filter, index) => (
              <Select
                selectedOption={
                  VALUE_TYPE_OPTIONS.find(({ value }) => value === filter.valueType) ?? null
                }
                options={VALUE_TYPE_OPTIONS}
                onChange={({ detail }) =>
                  changeValueType(index, detail.selectedOption.value as FilterValueType)
                }
              />
            ),
          },
          {
            label: 'Value',
            control: (filter, index) =>
              filter.valueType === 'BOOLEAN' ? (
                <Select
                  selectedOption={
                    BOOLEAN_OPTIONS.find(({ value }) => value === filter.value) ?? null
                  }
                  options={BOOLEAN_OPTIONS}
                  onChange={({ detail }) =>
                    changeFilter(index, { value: detail.selectedOption.value })
                  }
                />
              ) : (
                <Input
                  value={filter.value}
                  placeholder="Enter value"
                  onChange={({ detail }) => changeFilter(index, { value: detail.value })}
                />
              ),
            errorText: (_filter, index) => errors?.filters?.[index]?.value,
          },
        ]}
        onAddButtonClick={() => onChange({ filters: [...filters, EMPTY_FILTER] })}
        onRemoveButtonClick={({ detail }) =>
          onChange({ filters: filters.filter((_filter, index) => index !== detail.itemIndex) })
        }
      />
    </FormField>
  );
}

function SamplingFields(props: FieldsProps) {
  const { values, errors, onChange } = props;
  return (
    <SpaceBetween size="l">
      <FormField
        label="Sampling percentage"
        description="The share of the traces to evaluate."
        constraintText="From 0.01 to 100."
        errorText={errors?.samplingPercentage}
      >
        <Input
          value={values.samplingPercentage}
          inputMode="decimal"
          onChange={({ detail }) => onChange({ samplingPercentage: detail.value })}
        />
      </FormField>
      <FormField
        label={optionalLabel('Session timeout')}
        description="A session without activity for this long counts as complete."
        constraintText="In minutes, from 1 to 1440. The default is 15."
        errorText={errors?.sessionTimeout}
      >
        <Input
          value={values.sessionTimeout}
          inputMode="numeric"
          onChange={({ detail }) => onChange({ sessionTimeout: detail.value })}
        />
      </FormField>
      <FiltersField {...props} />
    </SpaceBetween>
  );
}

interface ConfigurationFormFieldsProps extends FieldsProps {
  defaultRoleName: string;
  /** Set to edit: the name is fixed, and Enable and Disable are actions of their own. */
  stored?: EvaluationConfiguration;
}

export function ConfigurationFormFields({
  defaultRoleName,
  stored,
  ...props
}: ConfigurationFormFieldsProps) {
  const { values, errors, onChange } = props;
  const otherSettings = stored?.otherSettings ?? [];
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Configuration details</Header>}>
        <SpaceBetween size="l">
          {!stored && (
            <FormField label="Name" constraintText={NAME_CONSTRAINT} errorText={errors?.name}>
              <Input
                value={values.name}
                placeholder="Enter a name"
                onChange={({ detail }) => onChange({ name: detail.value })}
              />
            </FormField>
          )}
          <FormField
            label={optionalLabel('Description')}
            constraintText="Up to 200 characters."
            errorText={errors?.description}
          >
            <Textarea
              value={values.description}
              rows={2}
              placeholder="Enter a description"
              onChange={({ detail }) => onChange({ description: detail.value })}
            />
          </FormField>
          {!stored && (
            <Checkbox
              checked={values.isEnabled}
              onChange={({ detail }) => onChange({ isEnabled: detail.checked })}
            >
              Enable the configuration after it is created
            </Checkbox>
          )}
          {otherSettings.length > 0 && (
            <Box color="text-body-secondary">
              The configuration also has settings that this form does not show:{' '}
              {formatOtherSettings(otherSettings)}. They stay as they are.
            </Box>
          )}
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header variant="h2" description="The agent traces to evaluate, from CloudWatch Logs.">
            Data source
          </Header>
        }
      >
        <DataSourceFields {...props} />
      </Container>
      <Container
        header={
          <Header variant="h2" description="Each evaluator scores the traces of the data source.">
            Evaluators
          </Header>
        }
      >
        <EvaluatorsField
          value={values.evaluatorIds}
          onChange={(evaluatorIds) => onChange({ evaluatorIds })}
          constraintText={EVALUATORS_CONSTRAINT}
          errorText={errors?.evaluatorIds ?? undefined}
        />
      </Container>
      <Container header={<Header variant="h2">Filters and sampling</Header>}>
        <SamplingFields {...props} />
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="The service role that reads the traces, calls the models and writes the results."
          >
            Permissions
          </Header>
        }
      >
        <ServiceRoleField
          value={values.role}
          onChange={(role) => onChange({ role })}
          defaultRoleName={defaultRoleName}
          errorText={errors?.role}
        />
      </Container>
    </SpaceBetween>
  );
}
