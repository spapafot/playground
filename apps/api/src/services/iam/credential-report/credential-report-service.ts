import { GenerateCredentialReportCommand, GetCredentialReportCommand } from '@aws-sdk/client-iam';
import { setTimeout as delay } from 'node:timers/promises';
import type { IamContext } from '../iam-context.js';

type IamClients = Pick<IamContext, 'iam'>;

/** The emulator generates a report in a few seconds; these give it about ten. */
export const REPORT_POLL_INTERVAL_MS = 500;
export const REPORT_POLL_ATTEMPTS = 20;
const NOT_READY_ERROR = 'CredentialReportNotReadyException';
const CONFLICT_STATUS = 409;

export interface CredentialReport {
  /** IAM keeps a report for four hours and returns it until then, as AWS does. */
  generatedTime: string | null;
  /** CSV, one line per user after the header. */
  content: string;
}

function isNotReady(error: unknown): boolean {
  return error instanceof Error && error.name === NOT_READY_ERROR;
}

function notReadyInTime(): Error {
  return Object.assign(
    new Error('The credential report is still being generated. Try again in a moment.'),
    { name: NOT_READY_ERROR, $metadata: { httpStatusCode: CONFLICT_STATUS } },
  );
}

/** Starts a report unless a recent one exists, then waits for it. */
export async function getCredentialReport(
  context: IamClients,
  pollIntervalMs = REPORT_POLL_INTERVAL_MS,
): Promise<CredentialReport> {
  await context.iam().send(new GenerateCredentialReportCommand({}));
  for (let attempt = 0; attempt < REPORT_POLL_ATTEMPTS; attempt += 1) {
    try {
      const response = await context.iam().send(new GetCredentialReportCommand({}));
      return {
        generatedTime: response.GeneratedTime?.toISOString() ?? null,
        content: new TextDecoder().decode(response.Content ?? new Uint8Array()),
      };
    } catch (error) {
      if (!isNotReady(error)) throw error;
      await delay(pollIntervalMs);
    }
  }
  throw notReadyInTime();
}
