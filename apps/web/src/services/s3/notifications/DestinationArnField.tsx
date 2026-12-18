import Autosuggest from '@cloudscape-design/components/autosuggest';
import FormField from '@cloudscape-design/components/form-field';
import { useQuery } from '@tanstack/react-query';

import type { DestinationOption } from './notification-destinations';

interface DestinationArnFieldProps {
  /** What is chosen, for example "SNS topic". */
  resourceName: string;
  /** The service whose resources are listed, for the query key. */
  serviceId: 'sns' | 'sqs';
  listOptions: () => Promise<DestinationOption[]>;
  value: string;
  onChange: (arn: string) => void;
  errorText?: string;
}

/** A topic or a queue: one of the listed ones, or a typed ARN. */
export function DestinationArnField({
  resourceName,
  serviceId,
  listOptions,
  value,
  onChange,
  errorText,
}: DestinationArnFieldProps) {
  const options = useQuery<DestinationOption[], Error>({
    queryKey: [serviceId, 'shared', 's3-destinations'],
    queryFn: listOptions,
    retry: false,
  });
  return (
    <FormField
      label={resourceName}
      description={`Choose an ${resourceName} or enter its ARN.`}
      errorText={errorText}
      constraintText={
        options.isError
          ? `The list couldn't be loaded: ${options.error.message} Enter the ARN instead.`
          : undefined
      }
    >
      <Autosuggest
        value={value}
        options={(options.data ?? []).map(({ arn, name }) => ({
          value: arn,
          label: name,
          description: arn,
        }))}
        statusType={options.isPending ? 'loading' : options.isError ? 'error' : 'finished'}
        loadingText="Loading"
        errorText="The list couldn't be loaded"
        empty="Nothing found"
        enteredTextLabel={(text) => `Use: "${text}"`}
        placeholder="Choose one or enter an ARN"
        ariaLabel={resourceName}
        filteringType="auto"
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}
