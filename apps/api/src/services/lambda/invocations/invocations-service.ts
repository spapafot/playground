import { InvokeCommand } from '@aws-sdk/client-lambda';
import type { LambdaContext } from '../lambda-context.js';
import { findReport, type InvocationReport } from './invocation-report.js';

export type InvocationType = 'RequestResponse' | 'Event';

export interface InvocationResult {
  statusCode: number;
  /** "Unhandled" or "Handled" when the function threw; the payload then holds the error. */
  functionError: string | null;
  payload: string;
  /** The last 4 KB of the execution log; null for asynchronous invocations. */
  logTail: string | null;
  executedVersion: string | null;
  requestId: string | null;
  report: InvocationReport | null;
}

export interface InvokeInput {
  payload: string;
  invocationType: InvocationType;
  qualifier?: string;
  /** Required by, and only allowed for, a function with tenant isolation. */
  tenantId?: string;
}

function decodePayload(payload: Uint8Array | undefined): string {
  return payload ? Buffer.from(payload).toString('utf8') : '';
}

function decodeLogResult(logResult: string | undefined): string | null {
  return logResult ? Buffer.from(logResult, 'base64').toString('utf8') : null;
}

export async function invokeFunction(
  context: LambdaContext,
  functionName: string,
  input: InvokeInput,
): Promise<InvocationResult> {
  const isSynchronous = input.invocationType === 'RequestResponse';
  const response = await context.lambda().send(
    new InvokeCommand({
      FunctionName: functionName,
      Qualifier: input.qualifier,
      InvocationType: input.invocationType,
      TenantId: input.tenantId,
      Payload: Buffer.from(input.payload, 'utf8'),
      LogType: isSynchronous ? 'Tail' : undefined,
    }),
  );
  const logTail = decodeLogResult(response.LogResult);
  const report = logTail ? findReport(logTail) : null;
  return {
    statusCode: response.StatusCode ?? 0,
    functionError: response.FunctionError ?? null,
    payload: decodePayload(response.Payload),
    logTail,
    executedVersion: response.ExecutedVersion ?? null,
    requestId: report?.requestId ?? response.$metadata.requestId ?? null,
    report,
  };
}
