import { ImportRestApiCommand } from '@aws-sdk/client-api-gateway';
import { ImportApiCommand } from '@aws-sdk/client-apigatewayv2';
import type { ApigatewayContext } from '../apigateway-context.js';
import { type HttpApiDetail, toHttpApiDetail } from '../http-apis/http-api-mappers.js';
import { type RestApiDetail, toRestApiDetail } from '../rest-apis/rest-api-mappers.js';

export interface ImportRestApiInput {
  /** An OpenAPI 2 or 3 definition, as JSON or YAML. */
  body: string;
  endpointType: 'REGIONAL' | 'EDGE' | 'PRIVATE';
  failOnWarnings: boolean;
}

export interface ImportHttpApiInput {
  /** An OpenAPI 3 definition as JSON; the emulator cannot import YAML for HTTP APIs. */
  body: string;
  failOnWarnings: boolean;
}

export interface ImportResult<Api> {
  api: Api;
  /** What the emulator skipped, such as methods with an unknown integration type. */
  warnings: string[];
}

/** New APIs from OpenAPI definitions; the definition's info.title becomes the API name. */
export function createApiImportService(context: ApigatewayContext) {
  async function importRestApi(input: ImportRestApiInput): Promise<ImportResult<RestApiDetail>> {
    const imported = await context.rest().send(
      new ImportRestApiCommand({
        body: new TextEncoder().encode(input.body),
        failOnWarnings: input.failOnWarnings,
        parameters: { endpointConfigurationTypes: input.endpointType },
      }),
    );
    return { api: toRestApiDetail(imported), warnings: imported.warnings ?? [] };
  }

  async function importHttpApi(input: ImportHttpApiInput): Promise<ImportResult<HttpApiDetail>> {
    const imported = await context
      .http()
      .send(new ImportApiCommand({ Body: input.body, FailOnWarnings: input.failOnWarnings }));
    return {
      api: toHttpApiDetail(imported, context.executeApiBaseUrl),
      warnings: imported.Warnings ?? [],
    };
  }

  return { importRestApi, importHttpApi };
}

export type ApiImportService = ReturnType<typeof createApiImportService>;
