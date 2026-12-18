import { request } from '../../../api/client';
import type {
  ApiDestinationDetail,
  ApiDestinationSettingsInput,
  ApiDestinationSummary,
  ConnectionDetail,
  ConnectionSummary,
  CreateApiDestinationInput,
  CreateConnectionInput,
  UpdateConnectionInput,
} from './integration-types';

const CONNECTIONS_PATH = '/eventbridge/connections';
const API_DESTINATIONS_PATH = '/eventbridge/api-destinations';

function connectionPath(name: string): string {
  return `${CONNECTIONS_PATH}/${encodeURIComponent(name)}`;
}

function apiDestinationPath(name: string): string {
  return `${API_DESTINATIONS_PATH}/${encodeURIComponent(name)}`;
}

export const integrationApi = {
  listConnections: async (): Promise<ConnectionSummary[]> =>
    (await request<{ connections: ConnectionSummary[] }>(CONNECTIONS_PATH)).connections,

  getConnection: async (name: string): Promise<ConnectionDetail> =>
    (await request<{ connection: ConnectionDetail }>(connectionPath(name))).connection,

  createConnection: (input: CreateConnectionInput): Promise<{ arn: string }> =>
    request<{ arn: string }>(CONNECTIONS_PATH, { method: 'POST', body: input }),

  updateConnection: (name: string, input: UpdateConnectionInput): Promise<{ arn: string }> =>
    request<{ arn: string }>(connectionPath(name), { method: 'PUT', body: input }),

  deauthorizeConnection: (name: string): Promise<void> =>
    request<void>(`${connectionPath(name)}/deauthorize`, { method: 'POST' }),

  deleteConnection: (name: string): Promise<void> =>
    request<void>(connectionPath(name), { method: 'DELETE' }),

  listApiDestinations: async (): Promise<ApiDestinationSummary[]> =>
    (await request<{ apiDestinations: ApiDestinationSummary[] }>(API_DESTINATIONS_PATH))
      .apiDestinations,

  getApiDestination: async (name: string): Promise<ApiDestinationDetail> =>
    (await request<{ apiDestination: ApiDestinationDetail }>(apiDestinationPath(name)))
      .apiDestination,

  createApiDestination: (input: CreateApiDestinationInput): Promise<{ arn: string }> =>
    request<{ arn: string }>(API_DESTINATIONS_PATH, { method: 'POST', body: input }),

  updateApiDestination: (
    name: string,
    settings: ApiDestinationSettingsInput,
  ): Promise<{ arn: string }> =>
    request<{ arn: string }>(apiDestinationPath(name), { method: 'PUT', body: settings }),

  deleteApiDestination: (name: string): Promise<void> =>
    request<void>(apiDestinationPath(name), { method: 'DELETE' }),
};
