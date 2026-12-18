import {
  type DestinationConfig,
  GetFunctionEventInvokeConfigCommand,
  PutFunctionEventInvokeConfigCommand,
  UpdateFunctionConfigurationCommand,
} from '@aws-sdk/client-lambda';
import { getConfiguration, isAwsError, waitUntilReady } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';

// What Lambda uses for a function without an event invoke configuration
const DEFAULT_RETRY_ATTEMPTS = 2;
const DEFAULT_EVENT_AGE_SECONDS = 21_600;

export interface AsyncInvocation {
  maximumRetryAttempts: number;
  maximumEventAgeInSeconds: number;
  onSuccessArn: string | null;
  onFailureArn: string | null;
  /** The dead-letter queue: an SQS queue or an SNS topic. */
  deadLetterArn: string | null;
}

export interface AsyncInvocationInput {
  maximumRetryAttempts: number;
  maximumEventAgeInSeconds: number;
  deadLetterArn: string | null;
}

/** The asynchronous invocation settings, with Lambda's defaults for a function without any. */
export async function getAsyncInvocation(
  context: LambdaContext,
  functionName: string,
): Promise<AsyncInvocation> {
  const { DeadLetterConfig: deadLetter } = await getConfiguration(context, functionName);
  const deadLetterArn = deadLetter?.TargetArn || null;
  try {
    const config = await context
      .lambda()
      .send(new GetFunctionEventInvokeConfigCommand({ FunctionName: functionName }));
    return {
      maximumRetryAttempts: config.MaximumRetryAttempts ?? DEFAULT_RETRY_ATTEMPTS,
      maximumEventAgeInSeconds: config.MaximumEventAgeInSeconds ?? DEFAULT_EVENT_AGE_SECONDS,
      onSuccessArn: config.DestinationConfig?.OnSuccess?.Destination ?? null,
      onFailureArn: config.DestinationConfig?.OnFailure?.Destination ?? null,
      deadLetterArn,
    };
  } catch (error) {
    if (!isAwsError(error, 'ResourceNotFoundException')) throw error;
    return {
      maximumRetryAttempts: DEFAULT_RETRY_ATTEMPTS,
      maximumEventAgeInSeconds: DEFAULT_EVENT_AGE_SECONDS,
      onSuccessArn: null,
      onFailureArn: null,
      deadLetterArn,
    };
  }
}

/** PutFunctionEventInvokeConfig replaces everything, so the caller passes the full settings. */
async function putEventInvokeConfig(
  context: LambdaContext,
  functionName: string,
  settings: AsyncInvocation,
): Promise<void> {
  const destinations: DestinationConfig = {
    OnSuccess: settings.onSuccessArn ? { Destination: settings.onSuccessArn } : {},
    OnFailure: settings.onFailureArn ? { Destination: settings.onFailureArn } : {},
  };
  await context.lambda().send(
    new PutFunctionEventInvokeConfigCommand({
      FunctionName: functionName,
      MaximumRetryAttempts: settings.maximumRetryAttempts,
      MaximumEventAgeInSeconds: settings.maximumEventAgeInSeconds,
      DestinationConfig: destinations,
    }),
  );
}

export async function updateAsyncInvocation(
  context: LambdaContext,
  functionName: string,
  input: AsyncInvocationInput,
): Promise<AsyncInvocation> {
  const current = await getAsyncInvocation(context, functionName);
  if (input.deadLetterArn !== current.deadLetterArn) {
    await waitUntilReady(context, functionName);
    await context.lambda().send(
      new UpdateFunctionConfigurationCommand({
        FunctionName: functionName,
        // An empty ARN is how Lambda removes the dead-letter queue
        DeadLetterConfig: { TargetArn: input.deadLetterArn ?? '' },
      }),
    );
    await waitUntilReady(context, functionName);
  }
  const settings = { ...current, ...input };
  await putEventInvokeConfig(context, functionName, settings);
  return settings;
}

/** Sets or, with null, removes one asynchronous destination and keeps the other settings. */
export async function setAsyncDestination(
  context: LambdaContext,
  functionName: string,
  condition: 'OnSuccess' | 'OnFailure',
  destinationArn: string | null,
): Promise<void> {
  const current = await getAsyncInvocation(context, functionName);
  await putEventInvokeConfig(context, functionName, {
    ...current,
    ...(condition === 'OnSuccess'
      ? { onSuccessArn: destinationArn }
      : { onFailureArn: destinationArn }),
  });
}
