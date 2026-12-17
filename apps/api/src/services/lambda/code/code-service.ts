import { GetFunctionCommand, UpdateFunctionCodeCommand } from '@aws-sdk/client-lambda';
import type { FunctionDetail } from '../functions/function-mappers.js';
import { getFunction } from '../functions/functions-service.js';
import { apiError, waitUntilReady } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import { ArchiveTooLargeError } from './archive-download.js';
import {
  type CodeFile,
  type FileChange,
  type OmittedFile,
  readArchive,
  replaceFiles,
} from './code-archive.js';

export interface FunctionCode {
  files: CodeFile[];
  omittedFiles: OmittedFile[];
  /** False when the package could not be opened, for example because it is too large. */
  editable: boolean;
  /** Why the files are missing when editable is false. */
  unavailableReason: string | null;
}

async function downloadFunctionArchive(
  context: LambdaContext,
  functionName: string,
  qualifier?: string,
): Promise<Uint8Array> {
  const response = await context
    .lambda()
    .send(new GetFunctionCommand({ FunctionName: functionName, Qualifier: qualifier }));
  const location = response.Code?.Location;
  if (!location) {
    throw apiError(
      'CodeLocationUnavailable',
      400,
      'The emulator did not return a location for the function code.',
    );
  }
  return context.downloadArchive(location);
}

export async function getFunctionCode(
  context: LambdaContext,
  functionName: string,
  qualifier?: string,
): Promise<FunctionCode> {
  try {
    const archive = await downloadFunctionArchive(context, functionName, qualifier);
    return { ...readArchive(archive), editable: true, unavailableReason: null };
  } catch (error) {
    if (!(error instanceof ArchiveTooLargeError)) throw error;
    return { files: [], omittedFiles: [], editable: false, unavailableReason: error.message };
  }
}

export async function deployFunctionCode(
  context: LambdaContext,
  functionName: string,
  changes: FileChange[],
): Promise<FunctionDetail> {
  await waitUntilReady(context, functionName);
  const archive = await downloadFunctionArchive(context, functionName);
  await context.lambda().send(
    new UpdateFunctionCodeCommand({
      FunctionName: functionName,
      ZipFile: replaceFiles(archive, changes),
    }),
  );
  await waitUntilReady(context, functionName);
  return getFunction(context, functionName);
}
