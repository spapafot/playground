import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { queueNameFromArn } from '../lambda-format';
import { useUpdateEventSourceMapping } from '../lambda-queries';
import type { EventSourceMapping } from '../lambda-types';
import { isTriggerActive, validatePollerFields, type PollerFields } from './trigger-form';

interface EditTriggerModalProps {
  functionName: string;
  mapping: EventSourceMapping;
  onDismiss: () => void;
}

/** Built without a capture: the poller settings of an SQS trigger that can change later. */
export function EditTriggerModal({ functionName, mapping, onDismiss }: EditTriggerModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateMapping = useUpdateEventSourceMapping(functionName);
  const [isActive, setIsActive] = useState(isTriggerActive(mapping));
  const [fields, setFields] = useState<PollerFields>({
    batchSize: String(mapping.batchSize ?? ''),
    batchWindow: String(mapping.maximumBatchingWindowInSeconds ?? 0),
    maximumConcurrency:
      mapping.maximumConcurrency === null ? '' : String(mapping.maximumConcurrency),
  });
  const [isSubmitted, setIsSubmitted] = useState(false);
  const { errors, values } = validatePollerFields(fields);
  const shownErrors = isSubmitted ? errors : {};
  const queueName = queueNameFromArn(mapping.eventSourceArn ?? '');

  function save(): void {
    setIsSubmitted(true);
    if (!values) return;
    updateMapping.mutate(
      {
        uuid: mapping.uuid,
        input: {
          enabled: isActive,
          batchSize: values.batchSize,
          maximumBatchingWindowInSeconds: values.maximumBatchingWindowInSeconds,
          maximumConcurrency: values.maximumConcurrency,
        },
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `The trigger ${queueName} was successfully updated.`,
          });
          onDismiss();
        },
        onError: (error) => reportError(error, 'Failed to update the trigger'),
      },
    );
  }

  const setField = (key: keyof PollerFields) => (value: string) =>
    setFields((current) => ({ ...current, [key]: value }));

  return (
    <Modal
      visible
      header={`Edit trigger ${queueName}`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={updateMapping.isPending} onClick={save}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <FormField label="Activate trigger">
          <Checkbox checked={isActive} onChange={({ detail }) => setIsActive(detail.checked)}>
            Select to activate the trigger.
          </Checkbox>
        </FormField>
        <FormField
          label="Batch size"
          description="The maximum number of records in each batch to send to the function."
          errorText={shownErrors.batchSize}
        >
          <Input
            type="number"
            value={fields.batchSize}
            ariaLabel="Batch size"
            onChange={({ detail }) => setField('batchSize')(detail.value)}
          />
        </FormField>
        <FormField
          label="Batch window"
          description="The maximum amount of time to gather records before invoking the function, in seconds."
          errorText={shownErrors.batchWindow}
        >
          <Input
            type="number"
            value={fields.batchWindow}
            ariaLabel="Batch window"
            onChange={({ detail }) => setField('batchWindow')(detail.value)}
          />
        </FormField>
        <FormField
          label="Maximum concurrency"
          description="The maximum number of concurrent function instances that the SQS event source can invoke."
          constraintText="Specify a value between 2 and 1000. To deactivate, leave the box empty."
          errorText={shownErrors.maximumConcurrency}
        >
          <Input
            type="number"
            value={fields.maximumConcurrency}
            ariaLabel="Maximum concurrency"
            onChange={({ detail }) => setField('maximumConcurrency')(detail.value)}
          />
        </FormField>
      </SpaceBetween>
    </Modal>
  );
}
