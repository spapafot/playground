import {
  GetRestApiCommand,
  type PatchOperation,
  UpdateRestApiCommand,
} from '@aws-sdk/client-api-gateway';
import { ExportApiCommand, UpdateApiCommand } from '@aws-sdk/client-apigatewayv2';
import { applyListEdit } from '../../shared/loaded-state.js';
import type { ApigatewayContext } from '../apigateway-context.js';
import { type HttpApiDetail, toHttpApiDetail } from '../http-apis/http-api-mappers.js';
import { type RestApiDetail, toRestApiDetail } from '../rest-apis/rest-api-mappers.js';
import { escapePatchKey, replaceWhenChanged } from '../rest-methods/method-patches.js';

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

/** Only the settings that change. */
export type UpdateRestApiSettingsInput = Partial<RestApiSettingsInput> & {
  /** The media types that the page showed: one added elsewhere since then stays. */
  loaded?: { binaryMediaTypes: string[] };
};

function binaryMediaTypePatches(
  current: string[],
  { binaryMediaTypes, loaded }: UpdateRestApiSettingsInput,
): PatchOperation[] {
  if (!binaryMediaTypes) return [];
  const wanted = applyListEdit(current, loaded?.binaryMediaTypes ?? current, binaryMediaTypes);
  const patchesFor = (op: 'add' | 'remove', types: string[]): PatchOperation[] =>
    types.map((type) => ({ op, path: `/binaryMediaTypes/${escapePatchKey(type)}` }));
  return [
    ...patchesFor(
      'remove',
      current.filter((type) => !wanted.includes(type)),
    ),
    ...patchesFor(
      'add',
      wanted.filter((type) => !current.includes(type)),
    ),
  ];
}

/** Binary media types are added and removed one at a time. */
export function restApiSettingsPatches(
  current: RestApiDetail,
  input: UpdateRestApiSettingsInput,
): PatchOperation[] {
  return [
    ...replaceWhenChanged('/name', current.name, input.name),
    ...replaceWhenChanged('/description', current.description ?? '', input.description),
    ...replaceWhenChanged(
      '/endpointConfiguration/ipAddressType',
      current.ipAddressType ?? '',
      input.ipAddressType,
    ),
    ...replaceWhenChanged(
      '/disableExecuteApiEndpoint',
      String(current.disableExecuteApiEndpoint),
      input.disableExecuteApiEndpoint?.toString(),
    ),
    ...replaceWhenChanged('/apiKeySource', current.apiKeySource ?? '', input.apiKeySource),
    ...replaceWhenChanged(
      '/minimumCompressionSize',
      current.minimumCompressionSize?.toString() ?? '',
      input.minimumCompressionSize === null ? '' : input.minimumCompressionSize?.toString(),
    ),
    ...binaryMediaTypePatches(current.binaryMediaTypes, input),
  ];
}

/** The editable settings of an API, and the export of an HTTP API. */
export function createApiSettingsService(context: ApigatewayContext) {
  /** UpdateApi keeps the settings it is not given. */
  async function updateHttpApi(
    apiId: string,
    input: Partial<HttpApiSettingsInput>,
  ): Promise<HttpApiDetail> {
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

  async function updateRestApi(
    apiId: string,
    input: UpdateRestApiSettingsInput,
  ): Promise<RestApiDetail> {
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
