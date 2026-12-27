import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../../components/InfoLink';
import { hasTextOutput } from '../../../catalog/catalog-format';
import { ModelSelectField } from '../../../components/ModelSelectField';
import {
  type CustomMetricsErrors,
  type CustomMetricsValues,
  MAX_CUSTOM_METRICS,
  NEW_CUSTOM_METRIC,
} from './custom-metrics';
import { CustomMetricFields } from './CustomMetricFields';

interface CustomMetricsContainerProps {
  values: CustomMetricsValues;
  errors: CustomMetricsErrors | undefined;
  variables: readonly string[];
  onChange: (values: CustomMetricsValues) => void;
}

/** "Custom Metrics - optional": metrics with instructions of your own for an evaluator model. */
export function CustomMetricsContainer({
  values,
  errors,
  variables,
  onChange,
}: CustomMetricsContainerProps) {
  const { metrics } = values;
  const remaining = MAX_CUSTOM_METRICS - metrics.length;
  return (
    <ExpandableSection
      variant="container"
      defaultExpanded
      headerText={
        <>
          Custom Metrics - <i>optional</i>
        </>
      }
      headerInfo={<InfoLink topic="Custom metrics" />}
    >
      <SpaceBetween size="l">
        <FormField
          label="Evaluator model for custom metrics"
          description="Choose a model to compute evaluation custom metrics."
          errorText={errors?.evaluatorModel}
        >
          <ModelSelectField
            purpose="Evaluator model for custom metrics"
            value={values.evaluatorModel}
            filterModel={hasTextOutput}
            onChange={(evaluatorModel) => onChange({ ...values, evaluatorModel })}
          />
        </FormField>
        {metrics.map((metric, index) => (
          <CustomMetricFields
            key={index}
            metric={metric}
            position={index + 1}
            errors={errors?.metrics[index]}
            variables={variables}
            onChange={(changed) =>
              onChange({
                ...values,
                metrics: metrics.map((other, position) => (position === index ? changed : other)),
              })
            }
            onRemove={() =>
              onChange({
                ...values,
                metrics: metrics.filter((_other, position) => position !== index),
              })
            }
          />
        ))}
        <SpaceBetween size="xs">
          <Button
            iconName="add-plus"
            formAction="none"
            disabled={remaining === 0}
            onClick={() => onChange({ ...values, metrics: [...metrics, NEW_CUSTOM_METRIC] })}
          >
            Add custom metrics
          </Button>
          <Box color="text-body-secondary" fontSize="body-s">
            Add up to {remaining} more metrics.
          </Box>
        </SpaceBetween>
      </SpaceBetween>
    </ExpandableSection>
  );
}
