import type { HttpApiSummary } from '../http-apis/http-api-mappers.js';
import type { HttpApiService } from '../http-apis/http-api-service.js';
import type { RestApiSummary } from '../rest-apis/rest-api-mappers.js';
import type { RestApiService } from '../rest-apis/rest-api-service.js';

/** HTTP APIs are always Regional; the console shows them so in the APIs list. */
const HTTP_API_ENDPOINT_TYPE = 'REGIONAL';

export type ApiProtocol = 'HTTP' | 'WEBSOCKET' | 'REST';

/** One row of the APIs list, which mixes HTTP and REST APIs as the console does. */
export interface ApiSummary {
  id: string;
  name: string;
  description: string | null;
  protocol: ApiProtocol;
  endpointType: string | null;
  createdDate: string | null;
  securityPolicy: string | null;
  apiStatus: string | null;
}

export function fromHttpApi(api: HttpApiSummary): ApiSummary {
  return {
    id: api.id,
    name: api.name,
    description: api.description,
    protocol: api.protocol,
    endpointType: HTTP_API_ENDPOINT_TYPE,
    createdDate: api.createdDate,
    securityPolicy: null,
    apiStatus: null,
  };
}

export function fromRestApi(api: RestApiSummary): ApiSummary {
  return {
    id: api.id,
    name: api.name,
    description: api.description,
    protocol: 'REST',
    endpointType: api.endpointType,
    createdDate: api.createdDate,
    securityPolicy: api.securityPolicy,
    apiStatus: api.apiStatus,
  };
}

export function createApigatewayService(httpApis: HttpApiService, restApis: RestApiService) {
  async function listApis(): Promise<ApiSummary[]> {
    const [http, rest] = await Promise.all([httpApis.listHttpApis(), restApis.listRestApis()]);
    return [...http.map(fromHttpApi), ...rest.map(fromRestApi)].sort((first, second) =>
      first.name.localeCompare(second.name),
    );
  }

  async function countApis(): Promise<number> {
    return (await listApis()).length;
  }

  return { listApis, countApis };
}

export type ApigatewayService = ReturnType<typeof createApigatewayService>;
