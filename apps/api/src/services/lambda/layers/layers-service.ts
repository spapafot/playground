import {
  type Architecture,
  DeleteLayerVersionCommand,
  GetLayerVersionByArnCommand,
  GetLayerVersionCommand,
  type LayerVersionsListItem,
  paginateListFunctions,
  paginateListLayers,
  paginateListLayerVersions,
  PublishLayerVersionCommand,
  type Runtime,
} from '@aws-sdk/client-lambda';
import { MAX_DOWNLOAD_BYTES } from '../code/code-service.js';
import { type PackageSource, toPackageParameters } from '../code/package-source.js';
import { apiError, normalizeLambdaDate } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';

/** "arn:aws:lambda:<region>:<account>:layer:<name>:<version>" */
const ARN_NAME_INDEX = 6;
const ARN_VERSION_INDEX = 7;

export interface LayerVersion {
  layerName: string;
  version: number;
  layerVersionArn: string;
  description: string;
  createdDate: string | null;
  compatibleRuntimes: string[];
  compatibleArchitectures: string[];
  licenseInfo: string;
}

export interface LayerVersionDetail extends LayerVersion {
  codeSize: number;
  codeSha256: string;
  /** The functions whose unpublished version uses this layer version. */
  functionNames: string[];
}

/** One row of a function's layers, in the order Lambda applies them. */
export interface FunctionLayerDetail {
  mergeOrder: number;
  layerVersionArn: string;
  layerName: string;
  version: number;
  /** Null when the layer version was deleted or belongs to another account. */
  compatibleRuntimes: string[] | null;
  compatibleArchitectures: string[] | null;
}

export interface PublishLayerVersionInput {
  layerName: string;
  description: string;
  licenseInfo: string;
  compatibleRuntimes: string[];
  compatibleArchitectures: string[];
  content: PackageSource;
}

function parseLayerVersionArn(arn: string): { layerName: string; version: number } {
  const parts = arn.split(':');
  return {
    layerName: parts[ARN_NAME_INDEX] ?? arn,
    version: Number(parts[ARN_VERSION_INDEX] ?? 0),
  };
}

export function toLayerVersion(item: LayerVersionsListItem): LayerVersion {
  const layerVersionArn = item.LayerVersionArn ?? '';
  return {
    ...parseLayerVersionArn(layerVersionArn),
    layerVersionArn,
    description: item.Description ?? '',
    createdDate: normalizeLambdaDate(item.CreatedDate),
    compatibleRuntimes: item.CompatibleRuntimes ?? [],
    compatibleArchitectures: item.CompatibleArchitectures ?? [],
    licenseInfo: item.LicenseInfo ?? '',
  };
}

/** Every layer, shown by its latest version. */
export async function listLayers(context: LambdaContext): Promise<LayerVersion[]> {
  const layers: LayerVersion[] = [];
  for await (const page of paginateListLayers({ client: context.lambda() }, {})) {
    for (const { LatestMatchingVersion: latest } of page.Layers ?? []) {
      if (latest) layers.push(toLayerVersion(latest));
    }
  }
  return layers;
}

/** Newest first. An unknown layer has no versions, which is an error for a page about it. */
export async function listLayerVersions(
  context: LambdaContext,
  layerName: string,
): Promise<LayerVersion[]> {
  const versions: LayerVersion[] = [];
  const pages = paginateListLayerVersions({ client: context.lambda() }, { LayerName: layerName });
  for await (const page of pages) {
    versions.push(...(page.LayerVersions ?? []).map(toLayerVersion));
  }
  if (versions.length === 0) {
    throw apiError('ResourceNotFoundException', 404, `The layer ${layerName} has no versions.`);
  }
  return versions.sort((a, b) => b.version - a.version);
}

async function listFunctionsWithLayer(
  context: LambdaContext,
  layerVersionArn: string,
): Promise<string[]> {
  const names: string[] = [];
  for await (const page of paginateListFunctions({ client: context.lambda() }, {})) {
    for (const { FunctionName: name, Layers: layers = [] } of page.Functions ?? []) {
      if (name && layers.some(({ Arn: arn }) => arn === layerVersionArn)) names.push(name);
    }
  }
  return names;
}

export async function getLayerVersion(
  context: LambdaContext,
  layerName: string,
  version: number,
): Promise<LayerVersionDetail> {
  const response = await context
    .lambda()
    .send(new GetLayerVersionCommand({ LayerName: layerName, VersionNumber: version }));
  const layerVersion = toLayerVersion(response);
  return {
    ...layerVersion,
    codeSize: response.Content?.CodeSize ?? 0,
    codeSha256: response.Content?.CodeSha256 ?? '',
    functionNames: await listFunctionsWithLayer(context, layerVersion.layerVersionArn),
  };
}

export async function downloadLayerVersion(
  context: LambdaContext,
  layerName: string,
  version: number,
): Promise<Uint8Array> {
  const { Content: content } = await context
    .lambda()
    .send(new GetLayerVersionCommand({ LayerName: layerName, VersionNumber: version }));
  return context.downloadArchive(content?.Location ?? '', MAX_DOWNLOAD_BYTES);
}

/** Creates the layer with its first version, or adds a version to an existing layer. */
export async function publishLayerVersion(
  context: LambdaContext,
  input: PublishLayerVersionInput,
): Promise<LayerVersion> {
  const response = await context.lambda().send(
    new PublishLayerVersionCommand({
      LayerName: input.layerName,
      Description: input.description,
      LicenseInfo: input.licenseInfo || undefined,
      CompatibleRuntimes: input.compatibleRuntimes as Runtime[],
      CompatibleArchitectures: input.compatibleArchitectures as Architecture[],
      Content: toPackageParameters(input.content),
    }),
  );
  return toLayerVersion(response);
}

export async function deleteLayerVersion(
  context: LambdaContext,
  layerName: string,
  version: number,
): Promise<void> {
  await context
    .lambda()
    .send(new DeleteLayerVersionCommand({ LayerName: layerName, VersionNumber: version }));
}

async function describeFunctionLayer(
  context: LambdaContext,
  layerVersionArn: string,
  index: number,
): Promise<FunctionLayerDetail> {
  const row = {
    mergeOrder: index + 1,
    layerVersionArn,
    ...parseLayerVersionArn(layerVersionArn),
  };
  try {
    const layer = await context
      .lambda()
      .send(new GetLayerVersionByArnCommand({ Arn: layerVersionArn }));
    return {
      ...row,
      compatibleRuntimes: layer.CompatibleRuntimes ?? [],
      compatibleArchitectures: layer.CompatibleArchitectures ?? [],
    };
  } catch {
    // A function keeps a layer version that was deleted later
    return { ...row, compatibleRuntimes: null, compatibleArchitectures: null };
  }
}

export function describeFunctionLayers(
  context: LambdaContext,
  layerVersionArns: string[],
): Promise<FunctionLayerDetail[]> {
  return Promise.all(
    layerVersionArns.map((arn, index) => describeFunctionLayer(context, arn, index)),
  );
}
