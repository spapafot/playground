import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { S3LocationField } from '../../components/S3LocationField';
import {
  type DistillationFormErrors,
  type DistillationFormValues,
  MAX_METADATA_FILTERS,
  type MetadataFilterErrors,
} from '../custom-models/distillation-form';
import type { MetadataFilter } from '../customization-types';

const CONDITION_OPTIONS = [
  { value: 'equals', label: 'Equals To' },
  { value: 'notEquals', label: 'Not Equals To' },
];
const NEW_FILTER: MetadataFilter = { key: '', condition: 'equals', value: '' };

interface MetadataFilterRowProps {
  filter: MetadataFilter;
  position: number;
  errors?: MetadataFilterErrors;
  onChange: (filter: MetadataFilter) => void;
  onRemove: () => void;
}

function MetadataFilterRow({
  filter,
  position,
  errors,
  onChange,
  onRemove,
}: MetadataFilterRowProps) {
  return (
    <div role="group" aria-label={`Filter ${position}`}>
      <SpaceBetween size="xs">
        <ColumnLayout columns={3}>
          <FormField label="Key" constraintText="Example: Department" errorText={errors?.key}>
            <Input
              value={filter.key}
              placeholder="Enter key"
              onChange={({ detail }) => onChange({ ...filter, key: detail.value })}
            />
          </FormField>
          <FormField label="Condition">
            <Select
              selectedOption={
                CONDITION_OPTIONS.find(({ value }) => value === filter.condition) ?? null
              }
              options={CONDITION_OPTIONS}
              onChange={({ detail }) =>
                onChange({
                  ...filter,
                  condition: detail.selectedOption.value as MetadataFilter['condition'],
                })
              }
            />
          </FormField>
          <FormField
            label="Value"
            constraintText="Example: Human Resources"
            errorText={errors?.value}
          >
            <Input
              value={filter.value}
              placeholder="Enter value"
              onChange={({ detail }) => onChange({ ...filter, value: detail.value })}
            />
          </FormField>
        </ColumnLayout>
        <Box float="right">
          <Button formAction="none" ariaLabel={`Remove filter ${position}`} onClick={onRemove}>
            Remove
          </Button>
        </Box>
      </SpaceBetween>
    </div>
  );
}

interface InvocationLogFieldsProps {
  values: DistillationFormValues;
  errors: DistillationFormErrors | null;
  onChange: (changes: Partial<DistillationFormValues>) => void;
}

/** What a distillation job reads from the invocation logs. */
export function InvocationLogFields({ values, errors, onChange }: InvocationLogFieldsProps) {
  const { metadataFilters } = values;
  return (
    <SpaceBetween size="l">
      <FormField
        stretch
        label="S3 location to access logs"
        constraintText="Browse S3 to select the S3 bucket prefix where prompts or prompts-pairs file exist."
        errorText={errors?.logsS3Uri}
      >
        <S3LocationField
          value={values.logsS3Uri}
          onChange={(logsS3Uri) => onChange({ logsS3Uri })}
          ariaLabel="S3 location to access logs"
          placeholder="s3://bucket/path-to-your-data/"
          invalid={Boolean(errors?.logsS3Uri)}
        />
      </FormField>
      <div>
        <Box variant="awsui-key-label">
          Request Metadata Filters - <i>optional</i>
        </Box>
        <Box color="text-body-secondary" fontSize="body-s">
          Apply filters to request metadata attributes in your invocation log.
        </Box>
      </div>
      {metadataFilters.map((filter, index) => (
        <MetadataFilterRow
          // The rows have no name of their own, and none is moved
          key={index}
          filter={filter}
          position={index + 1}
          errors={errors?.metadataFilters?.[index]}
          onChange={(changed) =>
            onChange({
              metadataFilters: metadataFilters.map((current, position) =>
                position === index ? changed : current,
              ),
            })
          }
          onRemove={() =>
            onChange({
              metadataFilters: metadataFilters.filter((_filter, position) => position !== index),
            })
          }
        />
      ))}
      <Button
        formAction="none"
        disabled={metadataFilters.length >= MAX_METADATA_FILTERS}
        onClick={() => onChange({ metadataFilters: [...metadataFilters, NEW_FILTER] })}
      >
        Add filters for request metadata
      </Button>
      <RadioGroup
        ariaLabel="Data to read from the invocation logs"
        value={values.usesResponses ? 'pairs' : 'prompts'}
        items={[
          {
            value: 'prompts',
            label: 'Read prompts',
            description: 'Allow access to read prompts from invocation logs.',
          },
          {
            value: 'pairs',
            label: 'Read prompt-response pairs',
            description:
              'Allow access to read prompt-response pairs from invocation logs. Retrieves responses only if there is an exact match between the specified teacher model and the model in the invocation log.',
          },
        ]}
        onChange={({ detail }) => onChange({ usesResponses: detail.value === 'pairs' })}
      />
    </SpaceBetween>
  );
}
