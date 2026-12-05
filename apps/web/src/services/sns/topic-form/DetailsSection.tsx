import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { AmountWithUnitField } from '../../../components/AmountWithUnitField';
import { InfoLink } from '../../../components/InfoLink';
import type { TopicType } from '../sns-types';
import { OptionalHeading } from './OptionalHeading';
import { CONSTRAINTS, FIFO_SUFFIX, type FifoThroughputScope } from './topic-form-model';
import type { TopicFormSectionProps } from './topic-form-types';

const NAME_COLUMNS = [{ colspan: 10 }, { colspan: 2 }];

function BulletList({ lines }: { lines: string[] }) {
  return (
    <ul>
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}

const TYPE_TILES = [
  {
    value: 'FIFO',
    label: 'FIFO (first-in, first-out)',
    description: (
      <BulletList
        lines={[
          'Strictly-preserved message ordering',
          'Exactly-once message delivery',
          'Subscription protocols: SQS',
        ]}
      />
    ),
  },
  {
    value: 'Standard',
    label: 'Standard',
    description: (
      <BulletList
        lines={[
          'Best-effort message ordering',
          'At-least once message delivery',
          'Subscription protocols: SQS, Lambda, Data Firehose, HTTP, SMS, email, mobile ' +
            'application endpoints',
        ]}
      />
    ),
  },
];

function TwoLines({ first, second }: { first: string; second: string }) {
  return (
    <>
      <div>{first}</div>
      <div>{second}</div>
    </>
  );
}

const THROUGHPUT_LABELS: Record<FifoThroughputScope, string> = {
  MessageGroup: 'Message group scope (Recommended for highest throughput)',
  Topic: 'Topic scope',
};

const THROUGHPUT_ITEMS = [
  {
    value: 'MessageGroup',
    label: THROUGHPUT_LABELS.MessageGroup,
    description: (
      <TwoLines
        first="Throughput: Maximum regional limits."
        second="Deduplication: Message deduplication is only verified within a message group."
      />
    ),
  },
  {
    value: 'Topic',
    label: THROUGHPUT_LABELS.Topic,
    description: (
      <TwoLines
        first="Throughput: 3000 message per second and a bandwidth of 20MB per second."
        second="Deduplication: Message deduplication is verified on the entire FIFO topic."
      />
    ),
  },
];

const HIGH_THROUGHPUT_DESCRIPTION =
  'Configure your FIFO topic for maximum throughput. Once enabled, this configuration cannot ' +
  'be modified.';

function EditableDetailFields({ values, errors, onChange }: TopicFormSectionProps) {
  const isFifo = values.type === 'FIFO';

  // Its own SpaceBetween: a fragment counts as one child of the surrounding one
  return (
    <SpaceBetween size="l">
      <FormField
        label={<OptionalHeading text="Display name" />}
        info={<InfoLink topic="Display name" />}
        description={
          'To use this topic with SMS subscriptions, enter a display name. Only the first 10 ' +
          'characters are displayed in an SMS message.'
        }
        constraintText={CONSTRAINTS.displayName}
        errorText={errors.fields.displayName}
      >
        <Input
          value={values.displayName}
          placeholder="My Topic"
          onChange={({ detail }) => onChange({ displayName: detail.value })}
        />
      </FormField>
      <AmountWithUnitField
        label="Maximum message size"
        info={<InfoLink topic="Maximum message size" />}
        description="The largest message size this topic accepts."
        constraintText={CONSTRAINTS.maximumMessageSize}
        errorText={errors.fields.maximumMessageSize}
        amount={values.maximumMessageSizeKib}
        onAmountChange={(maximumMessageSizeKib) => onChange({ maximumMessageSizeKib })}
        unit="KiB"
      />
      {isFifo && (
        <FormField
          label="Content-based message deduplication"
          info={<InfoLink topic="Content-based message deduplication" />}
          description={
            'Enable default message deduplication based on message content. If unchecked, a ' +
            'deduplication ID must be provided for every publish request.'
          }
        >
          <Checkbox
            checked={values.contentBasedDeduplication}
            onChange={({ detail }) => onChange({ contentBasedDeduplication: detail.checked })}
          >
            Turn on message deduplication
          </Checkbox>
        </FormField>
      )}
    </SpaceBetween>
  );
}

function ReadOnlyDetails(props: TopicFormSectionProps) {
  const { values } = props;
  const isFifo = values.type === 'FIFO';

  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <SpaceBetween size="l">
        <KeyValuePairs
          columns={isFifo ? 3 : 2}
          items={[
            { label: 'Type', value: values.type },
            { label: 'Name', value: values.name },
            ...(isFifo
              ? [
                  {
                    label: 'High throughput',
                    value: THROUGHPUT_LABELS[values.fifoThroughputScope],
                  },
                ]
              : []),
          ]}
        />
        <EditableDetailFields {...props} />
      </SpaceBetween>
    </Container>
  );
}

export function DetailsSection(props: TopicFormSectionProps) {
  const { mode, values, errors, onChange } = props;
  if (mode === 'edit') {
    // Type, name and throughput scope are fixed once a topic exists.
    return <ReadOnlyDetails {...props} />;
  }

  const isFifo = values.type === 'FIFO';

  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="Type"
          info={<InfoLink topic="Topic type" />}
          description="Topic type cannot be modified after topic is created"
          stretch
        >
          <Tiles
            ariaLabel="Type"
            columns={2}
            value={values.type}
            items={TYPE_TILES}
            onChange={({ detail }) => onChange({ type: detail.value as TopicType })}
          />
        </FormField>
        <FormField
          label="Name"
          constraintText={isFifo ? `${CONSTRAINTS.name} ${CONSTRAINTS.fifoName}` : CONSTRAINTS.name}
          errorText={errors.fields.name}
          stretch
        >
          {isFifo ? (
            <Grid gridDefinition={NAME_COLUMNS}>
              <Input
                value={values.name}
                placeholder="MyTopic"
                ariaLabel="Name"
                ariaRequired
                onChange={({ detail }) => onChange({ name: detail.value })}
              />
              <Box padding={{ top: 'xxs' }}>{FIFO_SUFFIX}</Box>
            </Grid>
          ) : (
            <Input
              value={values.name}
              placeholder="MyTopic"
              ariaRequired
              onChange={({ detail }) => onChange({ name: detail.value })}
            />
          )}
        </FormField>
        {isFifo && (
          <FormField
            label="High throughput"
            info={<InfoLink topic="High throughput" />}
            description={HIGH_THROUGHPUT_DESCRIPTION}
          >
            <RadioGroup
              ariaLabel="High throughput"
              value={values.fifoThroughputScope}
              items={THROUGHPUT_ITEMS}
              onChange={({ detail }) =>
                onChange({ fifoThroughputScope: detail.value as FifoThroughputScope })
              }
            />
          </FormField>
        )}
        <EditableDetailFields {...props} />
      </SpaceBetween>
    </Container>
  );
}
