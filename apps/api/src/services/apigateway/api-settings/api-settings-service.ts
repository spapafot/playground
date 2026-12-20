import {
  GetRestApiCommand,
  type PatchOperation,
  UpdateRestApiCommand,
} from '@aws-sdk/client-api-gateway';
import { ExportApiCommand, UpdateApiCommand } from '@aws-sdk/client-apigatewayv2';
import type { ApigatewayContext } from '../apigateway-context.js';
import { type HttpApiDetail, toHttpApiDetail } from '../http-apis/http-api-mappers.js';
import { type RestApiDetail, toRestApiDetail } from '../rest-apis/rest-api-mappers.js';

export interface HttpApiSettingsInput {
  name: string;
  /** An empty description removes it. */
  description: string;
  ipAddressType: 'ipv4' | 'dualstack';
  disableExecuteApiEndpoint: boolean;
}

export interface HttpApiExportInput {
  outputType: 'JSON' | 'YAML';
  /** The stage whose deployed configuration is exported; the latest changes when left out. */
  stageName?: string;
  includeExtensions: boolean;
}

export interface RestApiSettingsInput {
  name: string;
  description: string;
  ipAddressType: 'ipv4' | 'dualstack';
  disableExecuteApiEndpoint: boolean;
  apiKeySource: 'HEADER' | 'AUTHORIZER';
  /** Null turns compression off. */
  minimumCompressionSize: number | null;
  binaryMediaTypes: string[];
}

/** A "/" inside a patch path segment is written "~1" (JSON pointer escaping). */
function escapePathSegment(segment: string): string {
  return segment.replaceAll('~', '~0').replaceAll('/', '~1');
}

/** Only changed values are sent; binary media types are added and removed one at a time. */
export function restApiSettingsPatches(
  current: RestApiDetail,
  input: RestApiSettingsInput,
): PatchOperation[] {
  const patches: PatchOperation[] = [];
  const replace = (path: string, value: string) => patches.push({ op: 'replace', path, value });
  if (input.name !== current.name) replace('/name', input.name);
  if (input.description !== (current.description ?? '')) replace('/description', input.description);
  if (input.ipAddressType !== current.ipAddressType) {
    replace('/endpointConfiguration/ipAddressType', input.ipAddressType);
  }
  if (input.disableExecuteApiEndpoint !== current.disableExecuteApiEndpoint) {
    replace('/disableExecuteApiEndpoint', String(input.disableExecuteApiEndpoint));
  }
  if (input.apiKeySource !== current.apiKeySource) replace('/apiKeySource', input.apiKeySource);
  if (input.minimumCompressionSize !== current.minimumCompressionSize) {
    replace('/minimumCompressionSize', input.minimumCompressionSize?.toString() ?? '');
  }
  for (const type of current.binaryMediaTypes) {
    if (!input.binaryMediaTypes.includes(type)) {
      patches.push({ op: 'remove', path: `/binaryMediaTypes/${escapePathSegment(type)}` });
    }
  }
  for (const type of input.binaryMediaTypes) {
    if (!current.binaryMediaTypes.includes(type)) {
      patches.push({ op: 'add', path: `/binaryMediaTypes/${escapePathSegment(type)}` });
    }
  }
  return patches;
}

/** The editable settings of an API, and the export of an HTTP API. */
export function createApiSettingsService(context: ApigatewayContext) {
  async function updateHttpApi(apiId: string, input: HttpApiSettingsInput): Promise<HttpApiDetail> {
    const api = await context.http().send(
      new UpdateApiCommand({
        ApiId: apiId,
        Name: input.name,
        Description: input.description,
        IpAddressType: input.ipAddressType,
        DisableExecuteApiEndpoint: input.disableExecuteApiEndpoint,
      }),
    );
    return toHttpApiDetail(api, context.executeApiBaseUrl);
  }

  async function exportHttpApi(apiId: string, input: HttpApiExportInput): Promise<string> {
    const { body } = await context.http().send(
      new ExportApiCommand({
        ApiId: apiId,
        Specification: 'OAS30',
        OutputType: input.outputType,
        StageName: input.stageName,
        IncludeExtensions: input.includeExtensions,
      }),
    );
    return new TextDecoder().decode(body);
  }

  async function updateRestApi(apiId: string, input: RestApiSettingsInput): Promise<RestApiDetail> {
    const current = toRestApiDetail(
      await context.rest().send(new GetRestApiCommand({ restApiId: apiId })),
    );
    const patchOperations = restApiSettingsPatches(current, input);
    if (patchOperations.length === 0) return current;
    return toRestApiDetail(
      await context.rest().send(new UpdateRestApiCommand({ restApiId: apiId, patchOperations })),
    );
  }

  return { updateHttpApi, exportHttpApi, updateRestApi };
}

export type ApiSettingsService = ReturnType<typeof createApiSettingsService>;
