import {
  type Architecture,
  GetFunctionCommand,
  UpdateFunctionCodeCommand,
} from '@aws-sdk/client-lambda';
import type { FunctionDetail } from '../functions/function-mappers.js';
import { getFunction } from '../functions/functions-service.js';
import { apiError, waitUntilReady } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import { ArchiveTooLargeError } from './archive-download.js';
import {
  applyChanges,
  type CodeChanges,
  type CodeFile,
  type OmittedFile,
  readArchive,
} from './code-archive.js';
import { type PackageSource, toPackageParameters } from './package-source.js';

/** Lambda's own limit for a package in Amazon S3, so every package can be downloaded. */
export const MAX_DOWNLOAD_BYTES = 250 * 1024 * 1024;

export interface FunctionCode {
  files: CodeFile[];
  omittedFiles: OmittedFile[];
  /** False when the package could not be opened, for example because it is too large. */
  editable: boolean;
  /** Why the files are missing when editable is false. */
  unavailableReason: string | null;
}

export async function downloadFunctionArchive(
  context: LambdaContext,
  functionName: string,
  qualifier?: string,
  maxBytes?: number,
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
  return context.downloadArchive(location, maxBytes);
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
  changes: CodeChanges,
): Promise<FunctionDetail> {
  await waitUntilReady(context, functionName);
  const archive = await downloadFunctionArchive(context, functionName);
  await context.lambda().send(
    new UpdateFunctionCodeCommand({
      FunctionName: functionName,
      ZipFile: applyChanges(archive, changes),
    }),
  );
  await waitUntilReady(context, functionName);
  return getFunction(context, functionName);
}

/** Replaces the whole package. */
export async function updateFunctionPackage(
  context: LambdaContext,
  functionName: string,
  source: PackageSource,
): Promise<FunctionDetail> {
  await waitUntilReady(context, functionName);
  await context
    .lambda()
    .send(
      new UpdateFunctionCodeCommand({ FunctionName: functionName, ...toPackageParameters(source) }),
    );
  await waitUntilReady(context, functionName);
  return getFunction(context, functionName);
}

/** Lambda only changes the architecture together with the code, so the same package goes back. */
export async function updateArchitecture(
  context: LambdaContext,
  functionName: string,
  architecture: Architecture,
): Promise<FunctionDetail> {
  await waitUntilReady(context, functionName);
  const archive = await downloadFunctionArchive(
    context,
    functionName,
    undefined,
    MAX_DOWNLOAD_BYTES,
  );
  await context.lambda().send(
    new UpdateFunctionCodeCommand({
      FunctionName: functionName,
      ZipFile: archive,
      Architectures: [architecture],
    }),
  );
  await waitUntilReady(context, functionName);
  return getFunction(context, functionName);
}
