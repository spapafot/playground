import {
  GetFunctionConfigurationCommand,
  type FunctionConfiguration as LambdaFunctionConfiguration,
} from '@aws-sdk/client-lambda';
import { z } from 'zod';
import type { LambdaContext } from './lambda-context.js';

export const LATEST_VERSION = '$LATEST';
export const MAX_DESCRIPTION_LENGTH = 256;
const DEFAULT_POLL_INTERVAL_MS = 250;
const DEFAULT_WAIT_TIMEOUT_MS = 20_000;
const MAX_FUNCTION_NAME_LENGTH = 64;
const FUNCTION_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;
/** A version number, "$LATEST" or an alias name. */
const QUALIFIER_PATTERN = /^[\w$-]+$/;

export const functionNameSchema = z
  .string()
  .min(1)
  .max(MAX_FUNCTION_NAME_LENGTH)
  .regex(FUNCTION_NAME_PATTERN, 'Function names use letters, numbers, hyphens and underscores');

export const arnSchema = z.string().startsWith('arn:', 'Enter an ARN');

const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const MAX_TAGS = 50;

export const tagsSchema = z
  .record(
    z
      .string()
      .min(1)
      .max(MAX_TAG_KEY_LENGTH)
      .refine((key) => !key.startsWith('aws:'), 'Tag keys cannot start with aws:'),
    z.string().max(MAX_TAG_VALUE_LENGTH),
  )
  .refine((tags) => Object.keys(tags).length <= MAX_TAGS, `Up to ${MAX_TAGS} tags`);

export const qualifierSchema = z.string().regex(QUALIFIER_PATTERN).optional();

export const qualifierQuerySchema = z.object({ qualifier: qualifierSchema });

/** Lambda takes a version or an alias as "<name>:<qualifier>" wherever it takes a function name. */
export function qualifiedFunctionName(functionName: string, qualifier: string | undefined): string {
  return qualifier ? `${functionName}:${qualifier}` : functionName;
}

// arn:aws:lambda:<region>:<account>:function:<name>, without a version or alias
const UNQUALIFIED_ARN_PARTS = 7;

/** Whether a function ARN names the function itself (or $LATEST), not a version or an alias. */
export function isUnqualifiedArn(functionArn: string): boolean {
  return (
    functionArn.split(':').length === UNQUALIFIED_ARN_PARTS ||
    functionArn.endsWith(`:${LATEST_VERSION}`)
  );
}

/**
 * The emulator lists the mappings of every version and alias for a bare function name. The
 * function keeps only its own, as each version lists its own under its qualified name.
 */
export function mapsToRequestedFunction(
  functionArn: string | null | undefined,
  functionName: string,
): boolean {
  return functionName.includes(':') || !functionArn || isUnqualifiedArn(functionArn);
}

export function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

/** An error the API error mapper passes on with this status and name. */
export function apiError(name: string, status: number, message: string): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: status } });
}

export function isAwsError(error: unknown, name: string): boolean {
  return error instanceof Error && error.name === name;
}

/** Lambda writes "2026-11-14T17:12:16.268+0000", which is not ISO 8601 as Date expects it. */
export function normalizeLambdaDate(value: string | undefined): string | null {
  if (!value) return null;
  const date = new Date(value.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function getConfiguration(
  context: LambdaContext,
  functionName: string,
  qualifier?: string,
): Promise<LambdaFunctionConfiguration> {
  return context
    .lambda()
    .send(
      new GetFunctionConfigurationCommand({ FunctionName: functionName, Qualifier: qualifier }),
    );
}

/**
 * The emulator keeps a new function "Pending" and an update "InProgress" for a few seconds,
 * and refuses invocations and further updates meanwhile with ResourceConflictException.
 * Waiting here means the next request from the console works.
 */
/**
 * A durable function is deleted in the background: DeleteFunction answers 202 and the function
 * stays listed as "Deleting" for a few seconds. Waiting here keeps a list that is fetched next
 * from showing it.
 */
export async function waitUntilDeleted(
  context: LambdaContext,
  functionName: string,
  qualifier?: string,
): Promise<void> {
  const deadline = Date.now() + (context.waitTimeoutMs ?? DEFAULT_WAIT_TIMEOUT_MS);
  for (;;) {
    try {
      const configuration = await getConfiguration(context, functionName, qualifier);
      if (configuration.State !== 'Deleting' || Date.now() >= deadline) return;
    } catch (error) {
      if (isAwsError(error, 'ResourceNotFoundException')) return;
      throw error;
    }
    await sleep(context.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS);
  }
}

export async function waitUntilReady(
  context: LambdaContext,
  functionName: string,
): Promise<LambdaFunctionConfiguration> {
  const deadline = Date.now() + (context.waitTimeoutMs ?? DEFAULT_WAIT_TIMEOUT_MS);
  for (;;) {
    const configuration = await getConfiguration(context, functionName);
    const isBusy =
      configuration.State === 'Pending' || configuration.LastUpdateStatus === 'InProgress';
    if (!isBusy || Date.now() >= deadline) return configuration;
    await sleep(context.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS);
  }
}
