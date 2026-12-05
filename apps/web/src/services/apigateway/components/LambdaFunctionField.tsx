import Autosuggest from '@cloudscape-design/components/autosuggest';
import FormField from '@cloudscape-design/components/form-field';

import { isNotFound } from '../../../api/client';
import { useLambdaFunctionOptions } from '../apigateway-queries';

interface LambdaFunctionFieldProps {
  value: string;
  errorText?: string;
  label?: string;
  description?: string;
  ariaLabel?: string;
  onChange: (value: string) => void;
}

function unavailableText(error: Error): string {
  if (isNotFound(error)) {
    return 'The Lambda function list is not available. Enter a function name or ARN.';
  }
  return `Lambda functions couldn't be loaded: ${error.message} Enter a function name or ARN.`;
}

/**
 * Lambda function picker. It offers the functions the Lambda service lists and always
 * accepts typed text, so it still works when that list cannot be loaded.
 */
export function LambdaFunctionField({
  value,
  errorText,
  label = 'Lambda function',
  description = 'Choose a function or enter its name or ARN.',
  ariaLabel,
  onChange,
}: LambdaFunctionFieldProps) {
  const functions = useLambdaFunctionOptions();
  const options = (functions.data ?? []).map((option) => ({
    value: option.functionArn,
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
        placeholder="Enter function name or ARN"
        ariaLabel={ariaLabel ?? label}
        filteringType="auto"
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}
