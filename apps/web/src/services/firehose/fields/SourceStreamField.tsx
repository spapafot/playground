import Autosuggest from '@cloudscape-design/components/autosuggest';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';

import { kinesisPaths } from '../../kinesis/kinesis-paths';
import { useDataStreams } from '../../kinesis/kinesis-queries';

interface SourceStreamFieldProps {
  /** An ARN. */
  value: string;
  errorText?: string;
  onChange: (streamArn: string) => void;
}

/** The Kinesis data stream that a Firehose stream reads. */
export function SourceStreamField({ value, errorText, onChange }: SourceStreamFieldProps) {
  const streams = useDataStreams();
  return (
    <FormField
      label="Kinesis data stream"
      constraintText={
        streams.isError
          ? `Data streams couldn't be loaded: ${streams.error.message} Enter the ARN instead.`
          : 'Format: arn:aws:kinesis:[Region]:[AccountId]:stream/[StreamName]'
      }
      errorText={errorText}
      secondaryControl={
        <Button
          href={kinesisPaths.createDataStream}
          target="_blank"
          iconName="external"
          iconAlign="right"
        >
          Create
        </Button>
      }
    >
      <Autosuggest
        value={value}
        options={(streams.data ?? []).map(({ name, arn }) => ({
          value: arn,
          label: name,
          description: arn,
        }))}
        statusType={streams.isPending ? 'loading' : streams.isError ? 'error' : 'finished'}
        loadingText="Loading data streams"
        errorText="Data streams couldn't be loaded"
        empty="No data streams"
        enteredTextLabel={(text) => `Use: "${text}"`}
        placeholder="Choose a data stream or enter a data stream ARN"
        ariaRequired
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}
