import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { CollapsibleSection } from '../components/CollapsibleSection';
import { RolePermissionsFields } from '../components/RolePermissionsFields';
import { SubSection } from '../components/SubSection';
import {
  type ConfigurationFormErrors,
  type ConfigurationFormValues,
  EMPTY_FILTER,
  type FilterRow,
  type FilterValueType,
  MAX_FILTERS,
} from './configuration-form';
import { FILTER_OPERATOR_LABELS, formatOtherSettings } from './evaluations-format';
import type { EvaluationConfiguration, FilterOperator } from './evaluations-types';
import './evaluations.css';
import { NAME_CONSTRAINT } from './evaluator-form';
import { EvaluatorsSection } from './EvaluatorsSection';
import { InputDataSourceSection } from './InputDataSourceSection';
import { SamplingRateField } from './SamplingRateField';

const DESCRIPTION_ROWS = 6;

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

interface FieldsProps {
  values: ConfigurationFormValues;
  /** Null until the first submit. */
  errors: ConfigurationFormErrors | null;
  onChange: (changes: Partial<ConfigurationFormValues>) => void;
}

function FiltersField({ values, errors, onChange }: FieldsProps) {
  const { filters } = values;
  const free = Math.max(MAX_FILTERS - filters.length, 0);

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
    <FormField label="Filter traces" stretch>
      <AttributeEditor
        items={filters}
        addButtonText="Add filter"
        removeButtonText="Remove"
        removeButtonAriaLabel={({ key }) => `Remove filter ${key}`.trim()}
        disableAddButton={filters.length >= MAX_FILTERS}
        additionalInfo={`You can add ${free} more ${free === 1 ? 'filter' : 'filters'}`}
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

function DetailsSection({ values, errors, onChange, stored }: ConfigurationFormFieldsProps) {
  const hasOptionalError = Boolean(errors?.description ?? errors?.sessionTimeout);
  const otherSettings = stored?.otherSettings ?? [];
  return (
    <CollapsibleSection
      header="Evaluation configuration details"
      hasError={Boolean(errors?.name) || hasOptionalError}
    >
      <SpaceBetween size="l">
        {!stored && (
          <FormField
            label="Evaluation name"
            constraintText={NAME_CONSTRAINT}
            errorText={errors?.name}
          >
            <Input
              value={values.name}
              placeholder="Enter evaluation name"
              onChange={({ detail }) => onChange({ name: detail.value })}
            />
          </FormField>
        )}
        {!stored && (
          <Checkbox
            checked={values.isEnabled}
            description="This resource will be activated once created."
            onChange={({ detail }) => onChange({ isEnabled: detail.checked })}
          >
            Enable this evaluation configuration once created
          </Checkbox>
        )}
        <SubSection header="Additional configurations" isOptional hasError={hasOptionalError}>
          <SpaceBetween size="l">
            <FormField
              label="Description"
              constraintText="Maximum 200 characters."
              errorText={errors?.description}
            >
              <Textarea
                value={values.description}
                rows={DESCRIPTION_ROWS}
                placeholder="Enter evaluation description"
                onChange={({ detail }) => onChange({ description: detail.value })}
              />
            </FormField>
            <FormField
              label="Session idle timeout *"
              constraintText="Specify a duration between 1 and 60 minutes."
              errorText={errors?.sessionTimeout}
            >
              <div className="evaluation-timeout">
                <div className="evaluation-number">
                  <Input
                    value={values.sessionTimeout}
                    inputMode="numeric"
                    onChange={({ detail }) => onChange({ sessionTimeout: detail.value })}
                  />
                </div>
                <span className="evaluation-unit">minutes</span>
              </div>
            </FormField>
          </SpaceBetween>
        </SubSection>
        {otherSettings.length > 0 && (
          <Box color="text-body-secondary">
            The configuration also has settings that this form does not show:{' '}
            {formatOtherSettings(otherSettings)}. They stay as they are.
          </Box>
        )}
      </SpaceBetween>
    </CollapsibleSection>
  );
}

interface ConfigurationFormFieldsProps extends FieldsProps {
  defaultRoleName: string;
  /** Set to edit: the name is fixed, and Enable and Disable are actions of their own. */
  stored?: EvaluationConfiguration;
}

export function ConfigurationFormFields(props: ConfigurationFormFieldsProps) {
  const { values, errors, onChange, defaultRoleName } = props;
  const hasFilterError = errors?.filters?.some(({ key, value }) => Boolean(key ?? value)) ?? false;
  return (
    <SpaceBetween size="l">
      <DetailsSection {...props} />
      <EvaluatorsSection
        value={values.evaluatorIds}
        onChange={(evaluatorIds) => onChange({ evaluatorIds })}
        errorText={errors?.evaluatorIds ?? undefined}
      />
      <InputDataSourceSection values={values} errors={errors} onChange={onChange} />
      <CollapsibleSection
        header="Filters and sampling"
        description="Define filter criteria and sampling rates for traces to evaluate."
        hasError={hasFilterError || Boolean(errors?.samplingPercentage)}
      >
        <SpaceBetween size="l">
          <FiltersField values={values} errors={errors} onChange={onChange} />
          <SamplingRateField
            value={values.samplingPercentage}
            errorText={errors?.samplingPercentage}
            onChange={(samplingPercentage) => onChange({ samplingPercentage })}
          />
        </SpaceBetween>
      </CollapsibleSection>
      <CollapsibleSection
        header="Permissions"
        description="Configure IAM permissions for resource access."
        hasError={Boolean(errors?.role)}
      >
        <RolePermissionsFields
          heading="IAM runtime role"
          role={values.role}
          defaultRoleName={defaultRoleName}
          errorText={errors?.role}
          onChange={(role) => onChange({ role })}
        />
      </CollapsibleSection>
    </SpaceBetween>
  );
}
