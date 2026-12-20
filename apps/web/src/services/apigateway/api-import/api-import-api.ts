import { request } from '../../../api/client';
import type { HttpApiDetail, RestApiDetail, RestEndpointType } from '../apigateway-types';

export interface ImportRestApiInput {
  body: string;
  endpointType: RestEndpointType;
  failOnWarnings: boolean;
}

export interface ImportHttpApiInput {
  body: string;
  failOnWarnings: boolean;
}

export interface ImportResult<Api> {
  api: Api;
  /** What the emulator skipped while importing. */
  warnings: string[];
}

const IMPORTS_PATH = '/apigateway/imports';

export const apiImportApi = {
  importRestApi: async (input: ImportRestApiInput): Promise<ImportResult<RestApiDetail>> => {
    const body = await request<{ restApi: RestApiDetail; warnings: string[] }>(
      `${IMPORTS_PATH}/rest`,
      { method: 'POST', body: input },
    );
    return { api: body.restApi, warnings: body.warnings };
  },
  importHttpApi: (input: ImportHttpApiInput): Promise<ImportResult<HttpApiDetail>> =>
    request<ImportResult<HttpApiDetail>>(`${IMPORTS_PATH}/http`, { method: 'POST', body: input }),
};
