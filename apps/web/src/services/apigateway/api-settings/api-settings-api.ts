import { request } from '../../../api/client';
import { httpApiApiPath, restApiApiPath } from '../apigateway-api';
import type { HttpApiDetail, RestApiDetail } from '../apigateway-types';

export type IpAddressType = 'ipv4' | 'dualstack';

export interface HttpApiSettingsInput {
  name: string;
  description: string;
  ipAddressType: IpAddressType;
  disableExecuteApiEndpoint: boolean;
}

export interface RestApiSettingsInput extends HttpApiSettingsInput {
  apiKeySource: 'HEADER' | 'AUTHORIZER';
  minimumCompressionSize: number | null;
  binaryMediaTypes: string[];
}

export interface HttpApiExportInput {
  outputType: 'JSON' | 'YAML';
  /** Null exports the latest changes. */
  stageName: string | null;
  includeExtensions: boolean;
}

export const apiSettingsApi = {
  updateHttpApi: async (apiId: string, input: HttpApiSettingsInput): Promise<HttpApiDetail> =>
    (await request<{ api: HttpApiDetail }>(httpApiApiPath(apiId), { method: 'PUT', body: input }))
      .api,
  exportHttpApi: async (apiId: string, input: HttpApiExportInput): Promise<string> => {
    const query = new URLSearchParams({
      outputType: input.outputType,
      includeExtensions: String(input.includeExtensions),
    });
    if (input.stageName !== null) query.set('stageName', input.stageName);
    const body = await request<{ definition: string }>(
      `${httpApiApiPath(apiId)}/export?${query.toString()}`,
    );
    return body.definition;
  },
  updateRestApi: async (apiId: string, input: RestApiSettingsInput): Promise<RestApiDetail> =>
    (
      await request<{ restApi: RestApiDetail }>(`${restApiApiPath(apiId)}/settings`, {
        method: 'PUT',
        body: input,
      })
    ).restApi,
};
