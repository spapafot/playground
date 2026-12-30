import { useQuery } from '@tanstack/react-query';

import {
  lambdaFunctionOptionsQueryKey,
  listLambdaFunctionOptions,
} from '../../../components/lambda-function-options';

/** The name in an ARN, which can end with a version or an alias. */
const FUNCTION_NAME_PATTERN = /^(arn:[^:]+:lambda:[^:]+:\d{12}:function:([\w-]+))(?::[\w$-]+)?$/;

/**
 * The name of a function that the emulator doesn't have. Firehose takes its ARN all the same.
 * Undefined while the ARN is not complete, or the list of the functions could not be read.
 */
export function useMissingFunction(functionArn: string): string | undefined {
  const { data: functions } = useQuery({
    queryKey: lambdaFunctionOptionsQueryKey,
    queryFn: listLambdaFunctionOptions,
    retry: false,
    // "Create function" opens another tab, and the new function is there when the user comes back
    refetchOnWindowFocus: 'always',
  });
  const [, arn, name] = FUNCTION_NAME_PATTERN.exec(functionArn.trim()) ?? [];
  const isMissing = functions?.every((option) => option.functionArn !== arn) ?? false;
  return isMissing ? name : undefined;
}
