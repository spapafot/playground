import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import type { QueueType } from '../../../api/types';
import { CONSTRAINTS, FIFO_SUFFIX, type QueueFormMode } from './queue-form-model';
import type { QueueFormSectionProps } from './queue-form-types';

function TileDescription({ summary, lines }: { summary: string; lines: string[] }) {
  return (
    <>
      {summary}
      {lines.map((line) => (
        <div key={line}>{line}</div>
      ))}
    </>
  );
}

const TYPE_TILES = [
  {
    value: 'Standard',
    label: 'Standard',
    description: (
      <TileDescription
        summary="At-least-once delivery, message ordering isn't preserved"
        lines={['At-least once delivery', 'Best-effort ordering']}
      />
    ),
  },
  {
    value: 'FIFO',
    label: 'FIFO',
    description: (
      <TileDescription
        summary="First-in-first-out delivery, message ordering is preserved"
        lines={['First-in-first-out delivery', 'Exactly-once processing']}
      />
    ),
  },
];

export function DetailsSection({
  mode,
  values,
  errors,
  onChange,
}: QueueFormSectionProps & { mode: QueueFormMode }) {
  if (mode === 'edit') {
    // Type and name are fixed once a queue exists.
    return (
      <Container header={<Header variant="h2">Details</Header>}>
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Type', value: values.type },
            { label: 'Name', value: values.name },
          ]}
        />
      </Container>
    );
  }

  const isFifo = values.type === 'FIFO';

  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="Type"
          description="Choose the queue type for your application or cloud infrastructure."
          stretch
        >
          <Tiles
            ariaLabel="Type"
            columns={2}
            value={values.type}
            items={TYPE_TILES}
            onChange={({ detail }) => onChange({ type: detail.value as QueueType })}
          />
        </FormField>
        <Alert type="info">You can't change the queue type after you create a queue.</Alert>
        <FormField
          label="Name"
          constraintText={isFifo ? `${CONSTRAINTS.name} ${CONSTRAINTS.fifoName}` : CONSTRAINTS.name}
          errorText={errors.name}
        >
          <Input
            value={values.name}
            placeholder={isFifo ? `MyQueue${FIFO_SUFFIX}` : 'MyQueue'}
            ariaRequired
            onChange={({ detail }) => onChange({ name: detail.value })}
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}
