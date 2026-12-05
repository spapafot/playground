import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { QueueSummary } from '../../../api/types';
import { InfoLink } from '../../../components/InfoLink';
import { CONSTRAINTS } from './queue-form-model';
import type { QueueFormSectionProps } from './queue-form-types';
import { DISABLED, ENABLED, ENABLED_DISABLED_ITEMS } from './radio-options';

const ENABLE_LABEL = 'Set this queue to receive undeliverable messages.';

export function DeadLetterQueueSection({
  values,
  errors,
  candidateQueues,
  onChange,
}: QueueFormSectionProps & { candidateQueues: QueueSummary[] }) {
  // SQS requires the dead-letter queue to have the same type as its source queue.
  const queueOptions = candidateQueues
    .filter((queue) => queue.type === values.type)
    .map((queue) => ({ value: queue.arn, label: queue.name, description: queue.arn }));
  const selectedOption =
    queueOptions.find((option) => option.value === values.deadLetterQueueArn) ??
    (values.deadLetterQueueArn
      ? { value: values.deadLetterQueueArn, label: values.deadLetterQueueArn }
      : null);

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Dead-letter queue" />}
          description="Send undeliverable messages to a dead-letter queue."
        >
          Dead-letter queue - <i>Optional</i>
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField label={ENABLE_LABEL} stretch>
          <RadioGroup
            ariaLabel={ENABLE_LABEL}
            value={values.deadLetterQueueEnabled ? ENABLED : DISABLED}
            items={ENABLED_DISABLED_ITEMS}
            onChange={({ detail }) =>
              onChange({ deadLetterQueueEnabled: detail.value === ENABLED })
            }
          />
        </FormField>
        {values.deadLetterQueueEnabled && (
          <FormField
            label="Choose queue"
            description={`Only ${values.type} queues can be the dead-letter queue of this queue.`}
            errorText={errors.deadLetterQueueArn}
          >
            <Select
              placeholder="Choose a queue"
              empty={`No ${values.type} queues`}
              selectedOption={selectedOption}
              options={queueOptions}
              onChange={({ detail }) =>
                onChange({ deadLetterQueueArn: detail.selectedOption.value ?? '' })
              }
            />
          </FormField>
        )}
        {values.deadLetterQueueEnabled && (
          <FormField
            label="Maximum receives"
            description={
              'How many times a message can be received before it moves to the dead-letter ' +
              'queue.'
            }
            constraintText={CONSTRAINTS.maxReceiveCount}
            errorText={errors.maxReceiveCount}
          >
            <Input
              type="number"
              inputMode="numeric"
              value={values.maxReceiveCount}
              onChange={({ detail }) => onChange({ maxReceiveCount: detail.value })}
            />
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}
