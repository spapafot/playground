import { useQuery } from '@tanstack/react-query';

import {
  lambdaFunctionOptionsQueryKey,
  listLambdaFunctionOptions,
} from '../../../components/lambda-function-options';
import { lambdaApi } from '../../lambda/lambda-api';
import { lambdaQueryKeys } from '../../lambda/lambda-queries';

/** The ARN of a function with its name, and the version or the alias that can follow. */
const FUNCTION_ARN_PATTERN = /^(arn:[^:]+:lambda:[^:]+:\d{12}:function:([\w-]+))(?::([\w$-]+))?$/;
const LATEST_VERSION = '$LATEST';

/** "Create function" opens another tab, and the function is there when the user comes back. */
const READ_AGAIN_ON_RETURN = { retry: false, refetchOnWindowFocus: 'always' } as const;

async function listQualifiers(functionName: string): Promise<string[]> {
  const [versions, aliases] = await Promise.all([
    lambdaApi.listVersions(functionName),
    lambdaApi.listAliases(functionName),
  ]);
  return [
    LATEST_VERSION,
    ...versions.map(({ version }) => version),
    ...aliases.map(({ name }) => name),
  ];
}

/**
 * What the emulator doesn't have of a function, its version or its alias, as a sentence. Firehose
 * takes the ARN all the same. Undefined while the ARN is not complete, or when the functions could
 * not be read.
 */
export function useMissingFunction(functionArn: string): string | undefined {
  const [, arn, name = '', qualifier] = FUNCTION_ARN_PATTERN.exec(functionArn.trim()) ?? [];
  const { data: functions } = useQuery({
    queryKey: lambdaFunctionOptionsQueryKey,
    queryFn: listLambdaFunctionOptions,
    ...READ_AGAIN_ON_RETURN,
  });
  const exists = functions?.some((option) => option.functionArn === arn) ?? false;
  const { data: qualifiers } = useQuery({
    queryKey: [...lambdaQueryKeys.functionScope(name), 'qualifiers'],
    queryFn: () => listQualifiers(name),
    enabled: exists && qualifier !== undefined,
    ...READ_AGAIN_ON_RETURN,
  });
  if (!name || !functions) return undefined;
  if (!exists) return `There is no Lambda function ${name} in the emulator.`;
  return qualifier !== undefined && qualifiers?.includes(qualifier) === false
    ? `The Lambda function ${name} has no version or alias ${qualifier} in the emulator.`
    : undefined;
}
