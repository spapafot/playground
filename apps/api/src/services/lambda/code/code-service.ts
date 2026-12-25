import {
  type Architecture,
  GetFunctionCommand,
  type Runtime,
  UpdateFunctionCodeCommand,
  UpdateFunctionConfigurationCommand,
} from '@aws-sdk/client-lambda';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { withReportedRollback } from '../../shared/reported-rollback.js';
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
  /** The customer managed key that encrypts the package; null for the AWS managed key. */
  sourceKmsKeyArn: string | null;
  /** Changes with every deployment of other code. */
  codeSha256: string;
}

interface FunctionPackage {
  archive: Uint8Array;
  /** Encrypts the package. Lambda drops it when a deployment does not name it again. */
  sourceKmsKeyArn: string | undefined;
  codeSha256: string;
}

async function getCodeLocation(context: LambdaContext, functionName: string, qualifier?: string) {
  const { Code: code, Configuration: configuration } = await context
    .lambda()
    .send(new GetFunctionCommand({ FunctionName: functionName, Qualifier: qualifier }));
  return {
    location: code?.Location,
    sourceKmsKeyArn: code?.SourceKMSKeyArn,
    codeSha256: configuration?.CodeSha256 ?? '',
  };
}

async function downloadPackage(
  context: LambdaContext,
  functionName: string,
  qualifier?: string,
  maxBytes?: number,
): Promise<FunctionPackage> {
  const { location, ...code } = await getCodeLocation(context, functionName, qualifier);
  if (!location) {
    throw apiError(
      'CodeLocationUnavailable',
      400,
      'The emulator did not return a location for the function code.',
    );
  }
  return { archive: await context.downloadArchive(location, maxBytes), ...code };
}

export async function downloadFunctionArchive(
  context: LambdaContext,
  functionName: string,
  qualifier?: string,
  maxBytes?: number,
): Promise<Uint8Array> {
  const { archive } = await downloadPackage(context, functionName, qualifier, maxBytes);
  return archive;
}

export async function getFunctionCode(
  context: LambdaContext,
  functionName: string,
  qualifier?: string,
): Promise<FunctionCode> {
  try {
    const { archive, sourceKmsKeyArn, codeSha256 } = await downloadPackage(
      context,
      functionName,
      qualifier,
    );
    return {
      ...readArchive(archive),
      editable: true,
      unavailableReason: null,
      sourceKmsKeyArn: sourceKmsKeyArn ?? null,
      codeSha256,
    };
  } catch (error) {
    if (!(error instanceof ArchiveTooLargeError)) throw error;
    const code = await getCodeLocation(context, functionName, qualifier);
    return {
      files: [],
      omittedFiles: [],
      editable: false,
      unavailableReason: error.message,
      sourceKmsKeyArn: code.sourceKmsKeyArn ?? null,
      codeSha256: code.codeSha256,
    };
  }
}

export interface DeployCodeInput extends CodeChanges {
  /** The package that the editor was opened with. */
  loaded?: { codeSha256: string };
}

/**
 * Writes the changed files into the package that is deployed now. An edited file goes in whole, so
 * other code deployed since the editor was opened could lose its changes.
 */
export async function deployFunctionCode(
  context: LambdaContext,
  functionName: string,
  { loaded, ...changes }: DeployCodeInput,
): Promise<FunctionDetail> {
  await waitUntilReady(context, functionName);
  const { archive, sourceKmsKeyArn, codeSha256 } = await downloadPackage(context, functionName);
  assertLoadedState(`The code of ${functionName}`, loaded?.codeSha256, codeSha256);
  await context.lambda().send(
    new UpdateFunctionCodeCommand({
      FunctionName: functionName,
      ZipFile: applyChanges(archive, changes),
      SourceKMSKeyArn: sourceKmsKeyArn,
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
  const code = await getCodeLocation(context, functionName);
  await context.lambda().send(
    new UpdateFunctionCodeCommand({
      FunctionName: functionName,
      ...toPackageParameters(source),
      SourceKMSKeyArn: code.sourceKmsKeyArn,
    }),
  );
  await waitUntilReady(context, functionName);
  return getFunction(context, functionName);
}

/** Lambda only changes the architecture together with the code, so the same package goes back. */
async function deployForArchitecture(
  context: LambdaContext,
  functionName: string,
  architecture: Architecture,
): Promise<void> {
  const { archive, sourceKmsKeyArn } = await downloadPackage(
    context,
    functionName,
    undefined,
    MAX_DOWNLOAD_BYTES,
  );
  await context.lambda().send(
    new UpdateFunctionCodeCommand({
      FunctionName: functionName,
      ZipFile: archive,
      SourceKMSKeyArn: sourceKmsKeyArn,
      Architectures: [architecture],
    }),
  );
}

export interface ArchitectureInput {
  architecture: Architecture;
  runtime?: Runtime;
  handler?: string;
}

/** Changes the architecture, with the runtime and the handler when they were edited too. */
export async function updateArchitecture(
  context: LambdaContext,
  functionName: string,
  { architecture, runtime, handler }: ArchitectureInput,
): Promise<FunctionDetail> {
  const before = await waitUntilReady(context, functionName);
  const setRuntime = async (settings: { Runtime?: Runtime; Handler?: string }) => {
    await context
      .lambda()
      .send(new UpdateFunctionConfigurationCommand({ FunctionName: functionName, ...settings }));
    await waitUntilReady(context, functionName);
  };
  await withReportedRollback(
    `The runtime settings of ${functionName} are only partly saved.`,
    async (onFailure) => {
      if (runtime !== undefined || handler !== undefined) {
        await setRuntime({ Runtime: runtime, Handler: handler });
        onFailure(() =>
          setRuntime({
            Runtime: runtime === undefined ? undefined : before.Runtime,
            Handler: handler === undefined ? undefined : before.Handler,
          }),
        );
      }
      await deployForArchitecture(context, functionName, architecture);
    },
  );
  await waitUntilReady(context, functionName);
  return getFunction(context, functionName);
}
