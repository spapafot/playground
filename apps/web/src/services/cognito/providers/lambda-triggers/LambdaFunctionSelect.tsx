import Select, { type SelectProps } from '@cloudscape-design/components/select';

import { useLambdaFunctionOptions } from '../providers-queries';
import { functionNameFromArn } from './lambda-trigger-options';

interface LambdaFunctionSelectProps {
  /** The chosen function ARN, or '' for none. */
  value: string;
  invalid: boolean;
  onChange: (lambdaArn: string) => void;
}

function findSelectedOption(
  options: readonly SelectProps.Option[],
  value: string,
): SelectProps.Option | null {
  if (!value) return null;
  // Cognito accepts any function ARN, so a trigger can point at a function that is not listed
  return (
    options.find((option) => option.value === value) ?? {
      value,
      label: functionNameFromArn(value),
      description: value,
    }
  );
}

/** Picks a Lambda function by ARN from the functions the Lambda pages list. */
export function LambdaFunctionSelect({ value, invalid, onChange }: LambdaFunctionSelectProps) {
  const functions = useLambdaFunctionOptions();
  const options: SelectProps.Option[] = (functions.data ?? []).map((lambdaFunction) => ({
    value: lambdaFunction.functionArn,
    label: lambdaFunction.functionName,
    description: lambdaFunction.functionArn,
  }));

  return (
    <Select
      selectedOption={findSelectedOption(options, value)}
      options={options}
      placeholder="Choose a Lambda function"
      ariaLabel="Lambda function"
      filteringType="auto"
      invalid={invalid}
      statusType={functions.isPending ? 'loading' : functions.error ? 'error' : 'finished'}
      loadingText="Loading Lambda functions"
      errorText={
        functions.error ? `Failed to load Lambda functions: ${functions.error.message}` : undefined
      }
      recoveryText="Retry"
      onLoadItems={() => {
        if (functions.error) void functions.refetch();
      }}
      empty="No Lambda functions"
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
    />
  );
}
