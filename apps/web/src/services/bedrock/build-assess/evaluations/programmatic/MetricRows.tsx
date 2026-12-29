import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { S3LocationField } from '../../../components/S3LocationField';
import type { EvaluationTaskType } from '../../build-assess-types';
import { TASK_METRICS, type TaskMetric } from '../evaluation-options';
import {
  type MetricRow,
  type MetricRowErrors,
  nextMetric,
  taskMetric,
  toMetricRow,
} from './programmatic-form';

const BUILT_IN = 'built-in';
const OWN = 'own';

interface MetricRowFieldsProps {
  metric: TaskMetric;
  options: readonly TaskMetric[];
  row: MetricRow;
  errors: MetricRowErrors | undefined;
  usedMetrics: readonly string[];
  onChange: (row: MetricRow) => void;
  onRemove: () => void;
}

function MetricRowFields({
  metric,
  options,
  row,
  errors,
  usedMetrics,
  onChange,
  onRemove,
}: MetricRowFieldsProps) {
  function toggleDataset(dataset: string, isChecked: boolean): void {
    const chosen = metric.datasets
      .map(({ value }) => value)
      .filter((value) => (value === dataset ? isChecked : row.builtInDatasets.includes(value)));
    onChange({ ...row, builtInDatasets: chosen });
  }

  return (
    <div role="group" aria-label={`${metric.label} metric`}>
      <SpaceBetween size="m">
        <FormField
          label="Metric"
          secondaryControl={
            <Button formAction="none" ariaLabel={`Remove ${metric.label}`} onClick={onRemove}>
              Remove
            </Button>
          }
        >
          <Select
            triggerVariant="option"
            selectedOption={{
              value: metric.value,
              label: metric.label,
              description: metric.description,
            }}
            options={options.map(({ value, label, description }) => ({
              value,
              label,
              description,
              disabled: value !== metric.value && usedMetrics.includes(value),
            }))}
            onChange={({ detail }) => {
              const chosen = options.find(({ value }) => value === detail.selectedOption.value);
              if (chosen) onChange(toMetricRow(chosen));
            }}
          />
        </FormField>
        <FormField label="Choose a prompt dataset">
          <RadioGroup
            value={row.usesOwnDataset ? OWN : BUILT_IN}
            items={[
              { value: BUILT_IN, label: 'Available built-in datasets' },
              {
                value: OWN,
                label: 'Use your own prompt dataset',
                description: 'This is the S3 bucket where your prompt dataset is stored.',
              },
            ]}
            onChange={({ detail }) => onChange({ ...row, usesOwnDataset: detail.value === OWN })}
          />
        </FormField>
        {row.usesOwnDataset ? (
          <FormField
            label="S3 URI"
            description="A .jsonl file with one prompt per line."
            errorText={errors?.ownDatasetS3Uri}
          >
            <S3LocationField
              value={row.ownDatasetS3Uri}
              ariaLabel={`Prompt dataset of ${metric.label} S3 URI`}
              placeholder="s3://input-dataset-bucket/optional-prefix/prompts.jsonl"
              invalid={errors?.ownDatasetS3Uri !== undefined}
              onChange={(ownDatasetS3Uri) => onChange({ ...row, ownDatasetS3Uri })}
            />
          </FormField>
        ) : (
          <FormField errorText={errors?.builtInDatasets}>
            <>
              {metric.datasets.map(({ value, label, description }) => (
                <Checkbox
                  key={value}
                  checked={row.builtInDatasets.includes(value)}
                  description={description}
                  onChange={({ detail }) => toggleDataset(value, detail.checked)}
                >
                  {label}
                </Checkbox>
              ))}
            </>
          </FormField>
        )}
      </SpaceBetween>
    </div>
  );
}

interface MetricRowsProps {
  taskType: EvaluationTaskType;
  rows: readonly MetricRow[];
  errors: readonly MetricRowErrors[];
  onChange: (rows: MetricRow[]) => void;
}

/** Each metric of the evaluation with its own prompt datasets. */
export function MetricRows({ taskType, rows, errors, onChange }: MetricRowsProps) {
  const next = nextMetric({ taskType, rows: [...rows] });
  return (
    <SpaceBetween size="xl">
      {rows.map((row, index) => {
        const metric = taskMetric(taskType, row.metric);
        if (!metric) return null;
        return (
          <MetricRowFields
            key={row.metric}
            metric={metric}
            options={TASK_METRICS[taskType]}
            row={row}
            errors={errors[index]}
            usedMetrics={rows.map((other) => other.metric)}
            onChange={(changed) =>
              onChange(rows.map((other, position) => (position === index ? changed : other)))
            }
            onRemove={() => onChange(rows.filter((_other, position) => position !== index))}
          />
        );
      })}
      {next && (
        <Button
          iconName="add-plus"
          formAction="none"
          onClick={() => onChange([...rows, toMetricRow(next)])}
        >
          Add metric
        </Button>
      )}
    </SpaceBetween>
  );
}
