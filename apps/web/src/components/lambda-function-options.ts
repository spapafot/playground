import { request } from '../api/client';

/** A Lambda function offered by the pickers of other services. */
export interface LambdaFunctionOption {
  functionName: string;
  functionArn: string;
  runtime: string | null;
}

/**
 * Kept apart from the Lambda pages' own ['lambda', 'functions'] list, which holds a different
 * shape, but under ['lambda'] so a Lambda mutation that refreshes that prefix refreshes it too.
 */
export const lambdaFunctionOptionsQueryKey = ['lambda', 'function-options'] as const;

function isLambdaFunctionOption(value: unknown): value is LambdaFunctionOption {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate.functionName === 'string' && typeof candidate.functionArn === 'string';
}

/**
 * The answer is checked rather than trusted: an unknown shape fails, and the picker falls back
 * to a typed name or ARN.
 */
export async function listLambdaFunctionOptions(): Promise<LambdaFunctionOption[]> {
  const body = await request<unknown>('/lambda/functions');
  const functions =
    typeof body === 'object' && body !== null && 'functions' in body ? body.functions : undefined;
  if (!Array.isArray(functions) || !functions.every(isLambdaFunctionOption)) {
    throw new Error('The Lambda function list has an unexpected shape.');
  }
  return functions.map((option) => ({
    functionName: option.functionName,
    functionArn: option.functionArn,
    runtime: typeof option.runtime === 'string' ? option.runtime : null,
  }));
}
