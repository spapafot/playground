import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { ResourceArnField } from '../components/ResourceArnField';
import { FilterCriteriaField } from './FilterCriteriaField';
import { OptionalLabel } from './OptionalLabel';
import type { PollerCapabilities, PollerDraft, PollerErrors } from './poller-form';
import '../configuration/configuration.css';

interface PollerFieldsProps {
  capabilities: PollerCapabilities;
  draft: PollerDraft;
  errors: PollerErrors;
  onChange: (changes: Partial<PollerDraft>) => void;
}

/** The fields whose value is the text of a number input. */
type NumberField =
  | 'batchSize'
  | 'batchWindow'
  | 'maximumConcurrency'
  | 'minimumPollers'
  | 'maximumPollers'
  | 'retryAttempts'
  | 'recordAge'
  | 'parallelization'
  | 'tumblingWindow';

interface NumberInputProps extends Omit<PollerFieldsProps, 'capabilities'> {
  field: NumberField;
  label: string;
  description?: string;
  constraintText?: string;
  isRequired?: boolean;
}

function NumberInput({
  field,
  label,
  description,
  constraintText,
  isRequired = false,
  draft,
  errors,
  onChange,
}: NumberInputProps) {
  return (
    <FormField
      label={isRequired ? label : <OptionalLabel text={label} />}
      description={description}
      constraintText={constraintText}
      errorText={errors[field]}
    >
      <div className="lambda-narrow-input">
        <Input
          type="number"
          value={draft[field]}
          ariaLabel={label}
          onChange={({ detail }) => onChange({ [field]: detail.value })}
        />
      </div>
    </FormField>
  );
}

/** The "Event poller configuration" of Add trigger, Edit trigger and the mapping pages. */
export function PollerFields({ capabilities, draft, errors, onChange }: PollerFieldsProps) {
  const shared = { draft, errors, onChange };
  return (
    <SpaceBetween size="l">
      <Header variant="h2">Event poller configuration</Header>
      <Checkbox
        checked={draft.isActive}
        description="Select to activate the trigger now. Keep unchecked to create the trigger in a deactivated state for testing (recommended)."
        onChange={({ detail }) => onChange({ isActive: detail.checked })}
      >
        Activate trigger
      </Checkbox>
      {capabilities.provisionedMode && (
        <FormField
          label="Provisioned mode"
          description="Select to configure provisioned mode for your event source mapping, which allows you to optimize the throughput of your event-driven applications."
        >
          <Checkbox
            checked={draft.isProvisioned}
            onChange={({ detail }) => onChange({ isProvisioned: detail.checked })}
          >
            Configure
          </Checkbox>
        </FormField>
      )}
      {capabilities.provisionedMode && draft.isProvisioned && (
        <SpaceBetween direction="horizontal" size="l">
          <NumberInput
            {...shared}
            isRequired
            field="minimumPollers"
            label="Minimum event pollers"
          />
          <NumberInput
            {...shared}
            isRequired
            field="maximumPollers"
            label="Maximum event pollers"
          />
        </SpaceBetween>
      )}
      {capabilities.metrics && (
        <Checkbox
          checked={draft.metricsEnabled}
          description="Track the number of events polled, filtered, invoked, and dropped by your event source mapping."
          onChange={({ detail }) => onChange({ metricsEnabled: detail.checked })}
        >
          Enable EventCount metrics
        </Checkbox>
      )}
      <NumberInput
        {...shared}
        field="batchSize"
        label="Batch size"
        description="The maximum number of records in each batch to send to the function."
        constraintText={
          capabilities.maximumConcurrency
            ? 'The maximum is 10,000 for standard queues and 10 for FIFO queues.'
            : 'The maximum is 10,000.'
        }
      />
      <NumberInput
        {...shared}
        field="batchWindow"
        label="Batch window"
        description="The maximum amount of time to gather records before invoking the function, in seconds."
        constraintText={
          capabilities.maximumConcurrency
            ? 'When the batch size is greater than 10, set the batch window to at least 1 second.'
            : undefined
        }
      />
      {capabilities.maximumConcurrency && (
        <NumberInput
          {...shared}
          field="maximumConcurrency"
          label="Maximum concurrency"
          description="The maximum number of concurrent function instances that the SQS event source can invoke."
          constraintText="Specify a value between 2 and 1000. To deactivate, leave the box empty."
        />
      )}
      {capabilities.shardSettings && (
        <SpaceBetween size="l">
          <NumberInput
            {...shared}
            isRequired
            field="parallelization"
            label="Concurrent batches per shard"
            description="Process multiple batches from the same shard concurrently."
          />
          <NumberInput
            {...shared}
            field="retryAttempts"
            label="Retry attempts"
            description="The maximum number of times to retry when the function returns an error."
            constraintText="Leave the box empty to retry until the records expire."
          />
          <NumberInput
            {...shared}
            field="recordAge"
            label="Maximum age of record"
            description="The maximum age of a record that Lambda sends to the function, in seconds."
            constraintText="Leave the box empty for no limit."
          />
          <Checkbox
            checked={draft.splitBatch}
            description="If the function returns an error, split the batch into two before retrying."
            onChange={({ detail }) => onChange({ splitBatch: detail.checked })}
          >
            Split batch on error
          </Checkbox>
          <NumberInput
            {...shared}
            field="tumblingWindow"
            label="Tumbling window duration"
            description="The duration of a window that aggregates the state of its batches, in seconds."
            constraintText="Enter 0 to process every batch on its own."
          />
        </SpaceBetween>
      )}
      {capabilities.reportFailures && (
        <FormField
          label={<OptionalLabel text="Report batch item failures" />}
          description="Allow your function to return a partial successful response for a batch of records."
        >
          <Checkbox
            checked={draft.reportFailures}
            ariaLabel="Report batch item failures"
            onChange={({ detail }) => onChange({ reportFailures: detail.checked })}
          />
        </FormField>
      )}
      {capabilities.onFailureDestination && (
        <ResourceArnField
          type="queues"
          label="On-failure destination - optional"
          description="The ARN of an SQS queue, an SNS topic or an S3 bucket that receives records of batches that failed. The execution role must be able to send to it."
          placeholder="Destination ARN"
          value={draft.onFailureArn}
          onChange={(onFailureArn) => onChange({ onFailureArn })}
        />
      )}
      <FilterCriteriaField draft={draft} errors={errors} onChange={onChange} />
    </SpaceBetween>
  );
}
