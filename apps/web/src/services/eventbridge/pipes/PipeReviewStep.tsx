import Container from '@cloudscape-design/components/container';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { EMPTY_VALUE } from '../../../config';
import { LOG_LEVEL_LABELS } from '../components/logging-draft';
import { ReviewStepHeader } from '../components/ReviewStepHeader';
import { TARGET_KIND_LABELS } from '../eventbridge-format';
import { formatRoleChoice } from '../service-roles/format-role-choice';
import { PIPE_STEP, type PipeFormValues, pipeLogGroupName } from './pipe-form-model';
import { PIPE_SOURCE_LABELS, STARTING_POSITION_LABELS } from './pipe-labels';
import { isStreamSource } from './pipe-source-model';

const REVIEW_COLUMNS = 3;

interface PipeReviewStepProps {
  mode: 'create' | 'edit';
  values: PipeFormValues;
  stepTitles: string[];
  onEdit: (stepIndex: number) => void;
}

function reviewItems(
  mode: PipeReviewStepProps['mode'],
  values: PipeFormValues,
): Array<{ stepIndex: number; items: KeyValuePairsProps.Item[] }> {
  const { source, filters, enrichment, target, logging } = values;
  return [
    {
      stepIndex: PIPE_STEP.source,
      items: [
        { label: 'Pipe name', value: values.name.trim() },
        { label: 'Description', value: values.description.trim() || EMPTY_VALUE },
        {
          label: 'Source type',
          value: source.kind ? PIPE_SOURCE_LABELS[source.kind] : EMPTY_VALUE,
        },
        { label: 'Source ARN', value: source.arn.trim() },
        { label: 'Batch size', value: source.batchSize },
        { label: 'Batch window', value: `${source.batchingWindow} seconds` },
        ...(isStreamSource(source.kind)
          ? [
              {
                label: 'Starting position',
                value: STARTING_POSITION_LABELS[source.startingPosition],
              },
            ]
          : []),
      ],
    },
    {
      stepIndex: PIPE_STEP.filtering,
      items: [{ label: 'Event patterns', value: filters.length }],
    },
    {
      stepIndex: PIPE_STEP.enrichment,
      items: [
        {
          label: 'Enrichment service',
          value: enrichment.kind ? TARGET_KIND_LABELS[enrichment.kind] : 'None',
        },
        { label: 'Enrichment ARN', value: enrichment.arn.trim() || EMPTY_VALUE },
      ],
    },
    {
      stepIndex: PIPE_STEP.target,
      items: [
        {
          label: 'Target type',
          value: target.kind ? TARGET_KIND_LABELS[target.kind] : EMPTY_VALUE,
        },
        { label: 'Target ARN', value: target.arn.trim() },
        { label: 'Input template', value: target.inputTemplate.trim() || EMPTY_VALUE },
      ],
    },
    {
      stepIndex: PIPE_STEP.settings,
      items: [
        ...(mode === 'create'
          ? [
              {
                label: 'Activation',
                value: values.startsImmediately ? 'Start the pipe' : 'Leave the pipe stopped',
              },
            ]
          : []),
        { label: 'Execution role', value: formatRoleChoice(values.role) },
        { label: 'AWS KMS key', value: values.kmsKeyArn.trim() || 'AWS owned key' },
        { label: 'Log level', value: LOG_LEVEL_LABELS[logging.level] },
        {
          label: 'CloudWatch log group',
          value: (logging.level !== 'OFF' && pipeLogGroupName(values)) || EMPTY_VALUE,
        },
        ...(mode === 'create' ? [{ label: 'Tags', value: values.tags.length }] : []),
      ],
    },
  ];
}

export function PipeReviewStep({ mode, values, stepTitles, onEdit }: PipeReviewStepProps) {
  return (
    <SpaceBetween size="l">
      {reviewItems(mode, values).map(({ stepIndex, items }) => (
        <Container
          key={stepIndex}
          header={
            <ReviewStepHeader stepIndex={stepIndex} stepTitles={stepTitles} onEdit={onEdit} />
          }
        >
          <KeyValuePairs columns={REVIEW_COLUMNS} items={items} />
        </Container>
      ))}
    </SpaceBetween>
  );
}
