import Autosuggest from '@cloudscape-design/components/autosuggest';
import FormField from '@cloudscape-design/components/form-field';
import { useQuery } from '@tanstack/react-query';

import { isNotFound } from '../api/client';
import {
  type LambdaFunctionOption,
  lambdaFunctionOptionsQueryKey,
  listLambdaFunctionOptions,
} from './lambda-function-options';

export interface LambdaFunctionFieldProps {
  value: string;
  onChange: (value: string) => void;
  /** What a chosen function fills in. Typed text is passed on as it is either way. */
  valueAs?: 'arn' | 'name';
  errorText?: string;
  label?: string;
  description?: string;
  placeholder?: string;
  ariaLabel?: string;
}

/** The description says what a typed value may be, because the forms accept different ones. */
function unavailableText(error: Error): string {
  if (isNotFound(error)) {
    return 'The Lambda function list is not available. Enter the function instead.';
  }
  return `Lambda functions couldn't be loaded: ${error.message} Enter the function instead.`;
}

/**
 * Lambda function picker for other services' forms. It offers the functions the Lambda service
 * lists and always accepts typed text, so it still works when that list cannot be loaded.
 */
export function LambdaFunctionField({
  value,
  onChange,
  valueAs = 'arn',
  errorText,
  label = 'Lambda function',
  description = 'Choose a function or enter its name or ARN.',
  placeholder = 'Enter function name or ARN',
  ariaLabel,
}: LambdaFunctionFieldProps) {
  const functions = useQuery<LambdaFunctionOption[], Error>({
    queryKey: lambdaFunctionOptionsQueryKey,
    queryFn: listLambdaFunctionOptions,
    retry: false,
  });
  const options = (functions.data ?? []).map((option) => ({
    value: valueAs === 'arn' ? option.functionArn : option.functionName,
    label: option.functionName,
    description: option.functionArn,
    tags: option.runtime ? [option.runtime] : undefined,
  }));
  const statusType = functions.isPending ? 'loading' : functions.isError ? 'error' : 'finished';

  return (
    <FormField
      label={label}
      description={description}
      errorText={errorText}
      constraintText={functions.isError ? unavailableText(functions.error) : undefined}
    >
      <Autosuggest
        value={value}
        options={options}
        statusType={statusType}
        loadingText="Loading functions"
        errorText="Functions couldn't be loaded"
        empty="No functions found"
        enteredTextLabel={(text) => `Use: "${text}"`}
        placeholder={placeholder}
        ariaLabel={ariaLabel ?? label}
        filteringType="auto"
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}
