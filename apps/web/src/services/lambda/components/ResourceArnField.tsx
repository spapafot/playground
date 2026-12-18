import Autosuggest from '@cloudscape-design/components/autosuggest';
import FormField, { type FormFieldProps } from '@cloudscape-design/components/form-field';
import { useQuery } from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { lambdaQueryKeys } from '../lambda-queries';

/** The lists the API's /resource-options/:type answers. */
export type ResourceOptionType =
  | 'queues'
  | 'topics'
  | 'functions'
  | 'event-buses'
  | 'buckets'
  | 'rules'
  | 'iot-rules'
  | 'listeners'
  | 'log-groups'
  | 'table-streams';

interface ResourceOption {
  arn: string;
  name: string;
}

function useResourceOptions(type: ResourceOptionType) {
  return useQuery<ResourceOption[], ApiError>({
    queryKey: [...lambdaQueryKeys.all, 'resource-options', type],
    queryFn: async () =>
      (await request<{ options: ResourceOption[] }>(`/lambda/resource-options/${type}`)).options,
  });
}

interface ResourceArnFieldProps {
  type: ResourceOptionType;
  label: string;
  value: string;
  onChange: (arn: string) => void;
  description?: string;
  placeholder?: string;
  errorText?: string;
  info?: FormFieldProps['info'];
}

/** Picks a resource of another service by ARN; typed ARNs are accepted too. */
export function ResourceArnField({
  type,
  label,
  value,
  onChange,
  description,
  placeholder,
  errorText,
  info,
}: ResourceArnFieldProps) {
  const options = useResourceOptions(type);
  return (
    <FormField label={label} description={description} errorText={errorText} info={info}>
      <Autosuggest
        value={value}
        options={(options.data ?? []).map(({ arn, name }) => ({
          value: arn,
          label: name,
          description: arn,
        }))}
        enteredTextLabel={(text) => `Use: "${text}"`}
        statusType={options.isPending ? 'loading' : options.isError ? 'error' : 'finished'}
        loadingText="Loading resources"
        errorText="The list couldn't be loaded. Enter the ARN instead."
        recoveryText="Retry"
        onLoadItems={() => {
          // The dropdown's Retry button asks for the items again
          if (options.isError) void options.refetch();
        }}
        empty="No resources found"
        placeholder={placeholder}
        ariaLabel={label}
        onChange={({ detail }) => onChange(detail.value.trim())}
      />
    </FormField>
  );
}
