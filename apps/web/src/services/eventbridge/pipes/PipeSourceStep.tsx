import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { DateTimeField } from '../../../components/DateTimeField';
import { OptionalLabel } from '../components/OptionalLabel';
import { TargetResourceField } from '../targets/TargetResourceField';
import { PIPE_SOURCE_LABELS, STARTING_POSITION_LABELS } from './pipe-labels';
import { PIPE_NAME_CONSTRAINT, type PipeFormValues, type PipeNameErrors } from './pipe-form-model';
import {
  EMPTY_PIPE_SOURCE,
  isStreamSource,
  type PipeSourceDraft,
  type PipeSourceErrors,
} from './pipe-source-model';
import type { PipeSourceKind, StreamStartingPosition } from './pipe-types';

const DESCRIPTION_ROWS = 2;
const SOURCE_OPTIONS = (['sqs', 'kinesis', 'dynamodb'] as const).map((kind) => ({
  value: kind as string,
  label: PIPE_SOURCE_LABELS[kind],
}));

function startingPositionOptions(kind: PipeSourceKind | null) {
  const positions: StreamStartingPosition[] =
    kind === 'kinesis' ? ['LATEST', 'TRIM_HORIZON', 'AT_TIMESTAMP'] : ['LATEST', 'TRIM_HORIZON'];
  return positions.map((value) => ({ value, label: STARTING_POSITION_LABELS[value] }));
}

interface SourceFieldsProps {
  mode: 'create' | 'edit';
  source: PipeSourceDraft;
  errors: PipeSourceErrors;
  onChange: (source: PipeSourceDraft) => void;
}

interface NumberFieldProps {
  label: string;
  isOptional?: boolean;
  description?: string;
  constraintText?: string;
  value: string;
  errorText?: string;
  onChange: (value: string) => void;
}

function NumberField({ label, isOptional, value, onChange, ...field }: NumberFieldProps) {
  return (
    <FormField label={isOptional ? <OptionalLabel>{label}</OptionalLabel> : label} {...field}>
      <Input
        type="number"
        inputMode="numeric"
        value={value}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}

function StartingPositionFields({ mode, source, errors, onChange }: SourceFieldsProps) {
  const options = startingPositionOptions(source.kind);
  return (
    <SpaceBetween size="l">
      <FormField
        label="Starting position"
        description={
          mode === 'edit'
            ? "It can't be changed after the pipe was created."
            : 'Where in the stream the pipe starts to read.'
        }
      >
        <Select
          disabled={mode === 'edit'}
          selectedOption={options.find(({ value }) => value === source.startingPosition) ?? null}
          options={options}
          onChange={({ detail }) =>
            onChange({
              ...source,
              startingPosition: detail.selectedOption.value as StreamStartingPosition,
            })
          }
        />
      </FormField>
      {source.startingPosition === 'AT_TIMESTAMP' && mode === 'create' && (
        <DateTimeField
          label="Start at"
          constraintText="In UTC."
          value={source.startingAt}
          errorText={errors.startingAt}
          onChange={(startingAt) => onChange({ ...source, startingAt })}
        />
      )}
    </SpaceBetween>
  );
}

function StreamFailureFields({ mode, source, errors, onChange }: SourceFieldsProps) {
  // EventBridge Pipes has no way to turn the setting off again
  const isSplitFixed = mode === 'edit' && source.splitsFailedBatches;
  return (
    <SpaceBetween size="l">
      <NumberField
        label="Maximum age of record"
        isOptional
        description="In seconds. Older records are skipped. Leave it empty to keep trying until the record expires."
        constraintText="From 60 to 604800 seconds."
        value={source.maximumRecordAge}
        errorText={errors.maximumRecordAge}
        onChange={(maximumRecordAge) => onChange({ ...source, maximumRecordAge })}
      />
      <NumberField
        label="Retry attempts"
        isOptional
        description="Leave it empty to keep trying until the record expires."
        constraintText="From 0 to 10000."
        value={source.maximumRetryAttempts}
        errorText={errors.maximumRetryAttempts}
        onChange={(maximumRetryAttempts) => onChange({ ...source, maximumRetryAttempts })}
      />
      <NumberField
        label="Concurrent batches per shard"
        constraintText="From 1 to 10."
        value={source.parallelizationFactor}
        errorText={errors.parallelizationFactor}
        onChange={(parallelizationFactor) => onChange({ ...source, parallelizationFactor })}
      />
      <Checkbox
        checked={source.splitsFailedBatches}
        disabled={isSplitFixed}
        description={
          isSplitFixed
            ? "It can't be turned off once the pipe uses it."
            : 'Halves a batch that failed and tries each half on its own.'
        }
        onChange={({ detail }) => onChange({ ...source, splitsFailedBatches: detail.checked })}
      >
        Split batch on error
      </Checkbox>
      <TargetResourceField
        kind="sqs"
        label="Dead-letter queue - optional"
        description="Receives a message about each batch that was given up. The execution role must be allowed to send to it."
        value={source.deadLetterQueueArn}
        errorText={errors.deadLetterQueueArn}
        onChange={(deadLetterQueueArn) => onChange({ ...source, deadLetterQueueArn })}
      />
    </SpaceBetween>
  );
}

/** Whether one of the fields inside "Additional settings" has an error. */
function hasSettingsError(errors: PipeSourceErrors): boolean {
  return Object.keys(errors).some((field) => !['kind', 'arn', 'startingAt'].includes(field));
}

function SourceFields(props: SourceFieldsProps) {
  const { mode, source, errors, onChange } = props;
  const isStream = isStreamSource(source.kind);
  const [isExpanded, setIsExpanded] = useState(mode === 'edit');
  return (
    <SpaceBetween size="l">
      <FormField
        label="Source"
        errorText={errors.kind}
        description={
          mode === 'edit' ? "The source can't be changed after the pipe was created." : undefined
        }
      >
        {mode === 'edit' ? (
          <Input value={source.arn} ariaLabel="Source" readOnly />
        ) : (
          <Select
            selectedOption={SOURCE_OPTIONS.find(({ value }) => value === source.kind) ?? null}
            options={SOURCE_OPTIONS}
            placeholder="Choose a source"
            onChange={({ detail }) =>
              onChange({
                ...EMPTY_PIPE_SOURCE,
                kind: detail.selectedOption.value as PipeSourceKind,
              })
            }
          />
        )}
      </FormField>
      {mode === 'create' && source.kind && source.kind !== 'other' && (
        <TargetResourceField
          kind={source.kind}
          value={source.arn}
          errorText={errors.arn}
          onChange={(arn) => onChange({ ...source, arn })}
        />
      )}
      {isStream && <StartingPositionFields {...props} />}
      {source.kind && source.kind !== 'other' && (
        <ExpandableSection
          headerText="Additional settings"
          // An error inside must not stay hidden
          expanded={isExpanded || hasSettingsError(errors)}
          onChange={({ detail }) => setIsExpanded(detail.expanded)}
        >
          <SpaceBetween size="l">
            <NumberField
              label="Batch size"
              description="The most records the pipe handles at a time."
              constraintText="From 1 to 10000. Queue and event bus targets take up to 10."
              value={source.batchSize}
              errorText={errors.batchSize}
              onChange={(batchSize) => onChange({ ...source, batchSize })}
            />
            <NumberField
              label="Batch window"
              description="The most seconds to wait for a batch to fill."
              constraintText="From 0 to 300."
              value={source.batchingWindow}
              errorText={errors.batchingWindow}
              onChange={(batchingWindow) => onChange({ ...source, batchingWindow })}
            />
            {isStream && <StreamFailureFields {...props} />}
          </SpaceBetween>
        </ExpandableSection>
      )}
    </SpaceBetween>
  );
}

interface PipeSourceStepProps {
  mode: 'create' | 'edit';
  values: PipeFormValues;
  nameErrors: PipeNameErrors;
  sourceErrors: PipeSourceErrors;
  onChange: (changes: Partial<PipeFormValues>) => void;
}

export function PipeSourceStep({
  mode,
  values,
  nameErrors,
  sourceErrors,
  onChange,
}: PipeSourceStepProps) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Pipe detail</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Pipe name"
            constraintText={PIPE_NAME_CONSTRAINT}
            errorText={nameErrors.name}
          >
            <Input
              value={values.name}
              disabled={mode === 'edit'}
              onChange={({ detail }) => onChange({ name: detail.value })}
            />
          </FormField>
          <FormField
            label={<OptionalLabel>Description</OptionalLabel>}
            constraintText="Maximum 512 characters."
            errorText={nameErrors.description}
          >
            <Textarea
              value={values.description}
              rows={DESCRIPTION_ROWS}
              onChange={({ detail }) => onChange({ description: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container header={<Header variant="h2">Source</Header>}>
        <SourceFields
          mode={mode}
          source={values.source}
          errors={sourceErrors}
          onChange={(source) => onChange({ source })}
        />
      </Container>
    </SpaceBetween>
  );
}
