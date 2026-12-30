import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import type { DestinationType, SourceType, StreamDraft } from './stream-draft';

interface Choice<Type extends string> {
  value: Type;
  label: string;
  description: string;
}

const SOURCES: readonly Choice<SourceType>[] = [
  {
    value: 'Kinesis',
    label: 'Amazon Kinesis Data Streams',
    description:
      'Choose this option if you want to use Kinesis Data Streams as the data source for your Firehose stream.',
  },
  {
    value: 'DirectPut',
    label: 'Direct PUT',
    description:
      'Choose this option to create an Amazon Data Firehose stream that producer applications write to directly.',
  },
];
const DESTINATIONS: readonly Choice<DestinationType>[] = [
  {
    value: 'S3',
    label: 'Amazon S3',
    description:
      'Object storage built to store and retrieve any amount of data from anywhere. When you choose Amazon S3 as the destination, you can configure dynamic partitioning for your Firehose stream.',
  },
  {
    value: 'HttpEndpoint',
    label: 'HTTP Endpoint',
    description: 'A way to deliver data to your custom destination.',
  },
];

function findChoice<Type extends string>(choices: readonly Choice<Type>[], value?: string | null) {
  return choices.find((choice) => choice.value === value) ?? null;
}

interface SourceAndDestinationProps {
  draft: StreamDraft;
  showErrors: boolean;
  onChange: (changes: Partial<StreamDraft>) => void;
}

export function SourceAndDestination({ draft, showErrors, onChange }: SourceAndDestinationProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Specify the source and the destination for your Firehose stream. You cannot change the source and destination of your Firehose stream once it has been created."
        >
          Choose source and destination
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="Source"
          info={<InfoLink topic="Source" />}
          errorText={showErrors && draft.source === null ? 'Choose a source.' : undefined}
        >
          <Select
            selectedOption={findChoice(SOURCES, draft.source)}
            options={SOURCES}
            placeholder="Choose a source"
            onChange={({ detail }) => {
              const choice = findChoice(SOURCES, detail.selectedOption.value);
              if (choice) onChange({ source: choice.value });
            }}
          />
        </FormField>
        <FormField
          label="Destination"
          info={<InfoLink topic="Destination" />}
          errorText={showErrors && draft.destination === null ? 'Choose a destination.' : undefined}
        >
          <Select
            selectedOption={findChoice(DESTINATIONS, draft.destination)}
            options={DESTINATIONS}
            placeholder="Choose a destination"
            onChange={({ detail }) => {
              const choice = findChoice(DESTINATIONS, detail.selectedOption.value);
              if (choice) onChange({ destination: choice.value });
            }}
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}
