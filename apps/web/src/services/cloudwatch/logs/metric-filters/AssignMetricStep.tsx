import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import {
  MAX_DIMENSIONS,
  METRIC_UNITS,
  type MetricFilterDraft,
  type MetricFilterErrors,
} from './metric-filter-form';

const NO_UNIT_OPTION = { value: '', label: 'No unit' };
const UNIT_OPTIONS = [
  NO_UNIT_OPTION,
  ...METRIC_UNITS.map((unit) => ({ value: unit, label: unit })),
];

interface AssignMetricStepProps {
  draft: MetricFilterDraft;
  errors: MetricFilterErrors;
  isEditing: boolean;
  onChange: (changes: Partial<MetricFilterDraft>) => void;
}

/** Step 2: the filter's name and the metric it publishes. */
export function AssignMetricStep({ draft, errors, isEditing, onChange }: AssignMetricStepProps) {
  const selectedUnit = UNIT_OPTIONS.find((option) => option.value === draft.unit) ?? NO_UNIT_OPTION;

  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Create filter name</Header>}>
        <FormField
          label="Filter name"
          description={isEditing ? 'The name of a filter cannot be changed.' : undefined}
          constraintText="Up to 512 characters. Cannot contain colons (:) or asterisks (*)."
          errorText={errors.name}
        >
          <Input
            value={draft.name}
            disabled={isEditing}
            onChange={({ detail }) => onChange({ name: detail.value })}
          />
        </FormField>
      </Container>
      <Container header={<Header variant="h2">Metric details</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Metric namespace"
            description="Namespaces let you group similar metrics."
            errorText={errors.metricNamespace}
          >
            <Input
              value={draft.metricNamespace}
              onChange={({ detail }) => onChange({ metricNamespace: detail.value })}
            />
          </FormField>
          <FormField
            label="Metric name"
            description="Metric name identifies this metric, and must be unique within the namespace."
            errorText={errors.metricName}
          >
            <Input
              value={draft.metricName}
              onChange={({ detail }) => onChange({ metricName: detail.value })}
            />
          </FormField>
          <FormField
            label="Metric value"
            description={
              'The value published to the metric name when a filter pattern match occurs: a ' +
              'number, or a field of the pattern such as $.size.'
            }
            errorText={errors.metricValue}
          >
            <Input
              value={draft.metricValue}
              onChange={({ detail }) => onChange({ metricValue: detail.value })}
            />
          </FormField>
          <FormField
            label="Default value - optional"
            description={
              'The default value is published to the metric when the pattern does not match. If ' +
              'you leave this blank, no value is published when there is no match.'
            }
            errorText={errors.defaultValue}
          >
            <Input
              value={draft.defaultValue}
              inputMode="decimal"
              onChange={({ detail }) => onChange({ defaultValue: detail.value })}
            />
          </FormField>
          <FormField label="Unit - optional">
            <Select
              selectedOption={selectedUnit}
              options={UNIT_OPTIONS}
              filteringType="auto"
              onChange={({ detail }) => onChange({ unit: detail.selectedOption.value ?? '' })}
            />
          </FormField>
          <FormField
            label="Dimensions - optional"
            description={`Add up to ${MAX_DIMENSIONS} dimensions. A dimension value is a field of the pattern, such as $.service.`}
            errorText={errors.dimensions}
          >
            <AttributeEditor
              items={draft.dimensions}
              addButtonText="Add dimension"
              removeButtonText="Remove"
              disableAddButton={draft.dimensions.length >= MAX_DIMENSIONS}
              empty="No dimensions."
              onAddButtonClick={() =>
                onChange({ dimensions: [...draft.dimensions, { key: '', value: '' }] })
              }
              onRemoveButtonClick={({ detail }) =>
                onChange({
                  dimensions: draft.dimensions.filter((_item, index) => index !== detail.itemIndex),
                })
              }
              definition={[
                {
                  label: 'Dimension name',
                  control: (item, index) => (
                    <Input
                      value={item.key}
                      ariaLabel={`Dimension name ${index + 1}`}
                      onChange={({ detail }) =>
                        onChange({
                          dimensions: draft.dimensions.map((dimension, position) =>
                            position === index ? { ...dimension, key: detail.value } : dimension,
                          ),
                        })
                      }
                    />
                  ),
                },
                {
                  label: 'Dimension value',
                  control: (item, index) => (
                    <Input
                      value={item.value}
                      ariaLabel={`Dimension value ${index + 1}`}
                      onChange={({ detail }) =>
                        onChange({
                          dimensions: draft.dimensions.map((dimension, position) =>
                            position === index ? { ...dimension, value: detail.value } : dimension,
                          ),
                        })
                      }
                    />
                  ),
                },
              ]}
            />
          </FormField>
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
