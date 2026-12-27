import { request } from '../../../api/client';
import { encode, RDS_API_PATH } from '../rds-api';
import type {
  CreateIntegrationInput,
  CreateProxyEndpointInput,
  CreateProxyInput,
  DimensionKey,
  InsightsWindow,
  Integration,
  MetricSeries,
  ModifyIntegrationInput,
  ModifyProxyEndpointInput,
  ModifyProxyInput,
  Proxy,
  ProxyEndpoint,
  ProxyTarget,
  ProxyTargetGroup,
  RunStatementInput,
  Secret,
  StatementResult,
  TopDimensionGroup,
} from './connections-types';

const QUERY_EDITOR = `${RDS_API_PATH}/query-editor`;
const PROXIES = `${RDS_API_PATH}/proxies`;
const INSIGHTS = `${RDS_API_PATH}/insights`;
const INTEGRATIONS = `${RDS_API_PATH}/integrations`;
/**
 * The proxy form's pickers. ServiceRoleField builds `/<serviceId>/service-roles` from it, so the
 * role list is GET /rds/proxies/options/service-roles.
 */
export const PROXY_OPTIONS_SERVICE_ID = `${PROXIES}/options`.slice(1);

function proxyPath(name: string, suffix = ''): string {
  return `${PROXIES}/${encode(name)}${suffix}`;
}

function proxyEndpointPath(proxyName: string, endpointName = ''): string {
  return proxyPath(proxyName, `/endpoints${endpointName && `/${encode(endpointName)}`}`);
}

function windowQuery(window: Pick<InsightsWindow, 'startTime' | 'endTime'>): URLSearchParams {
  return new URLSearchParams({
    startTime: window.startTime.toISOString(),
    endTime: window.endTime.toISOString(),
  });
}

/** The connections area's calls; see docs/screens/rds-connections.md. */
export const connectionsApi = {
  listQueryEditorSecrets: async (): Promise<Secret[]> =>
    (await request<{ secrets: Secret[] }>(`${QUERY_EDITOR}/secrets`)).secrets,

  createCredentials: async (input: {
    clusterId: string;
    username: string;
    password: string;
  }): Promise<Secret> =>
    (
      await request<{ secret: Secret }>(`${QUERY_EDITOR}/credentials`, {
        method: 'POST',
        body: input,
      })
    ).secret,

  runStatement: async (input: RunStatementInput): Promise<StatementResult> =>
    (
      await request<{ result: StatementResult }>(`${QUERY_EDITOR}/statements`, {
        method: 'POST',
        body: input,
      })
    ).result,

  listProxies: async (): Promise<Proxy[]> => (await request<{ proxies: Proxy[] }>(PROXIES)).proxies,

  getProxy: async (name: string): Promise<Proxy> =>
    (await request<{ proxy: Proxy }>(proxyPath(name))).proxy,

  listProxySecrets: async (): Promise<Secret[]> =>
    (await request<{ secrets: Secret[] }>(`${PROXIES}/options/secrets`)).secrets,

  createProxy: async (input: CreateProxyInput): Promise<Proxy> =>
    (await request<{ proxy: Proxy }>(PROXIES, { method: 'POST', body: input })).proxy,

  modifyProxy: async (name: string, input: ModifyProxyInput): Promise<Proxy> =>
    (await request<{ proxy: Proxy }>(proxyPath(name), { method: 'PATCH', body: input })).proxy,

  deleteProxy: (name: string): Promise<void> =>
    request<void>(proxyPath(name), { method: 'DELETE' }),

  listTargetGroups: async (name: string): Promise<ProxyTargetGroup[]> =>
    (await request<{ targetGroups: ProxyTargetGroup[] }>(proxyPath(name, '/target-groups')))
      .targetGroups,

  listTargets: async (name: string): Promise<ProxyTarget[]> =>
    (await request<{ targets: ProxyTarget[] }>(proxyPath(name, '/targets'))).targets,

  listProxyEndpoints: async (proxyName: string): Promise<ProxyEndpoint[]> =>
    (await request<{ endpoints: ProxyEndpoint[] }>(proxyEndpointPath(proxyName))).endpoints,

  getProxyEndpoint: async (proxyName: string, endpointName: string): Promise<ProxyEndpoint> =>
    (await request<{ endpoint: ProxyEndpoint }>(proxyEndpointPath(proxyName, endpointName)))
      .endpoint,

  createProxyEndpoint: async (
    proxyName: string,
    input: CreateProxyEndpointInput,
  ): Promise<ProxyEndpoint> =>
    (
      await request<{ endpoint: ProxyEndpoint }>(proxyEndpointPath(proxyName), {
        method: 'POST',
        body: input,
      })
    ).endpoint,

  modifyProxyEndpoint: async (
    proxyName: string,
    endpointName: string,
    input: ModifyProxyEndpointInput,
  ): Promise<ProxyEndpoint> =>
    (
      await request<{ endpoint: ProxyEndpoint }>(proxyEndpointPath(proxyName, endpointName), {
        method: 'PATCH',
        body: input,
      })
    ).endpoint,

  deleteProxyEndpoint: (proxyName: string, endpointName: string): Promise<void> =>
    request<void>(proxyEndpointPath(proxyName, endpointName), { method: 'DELETE' }),

  getDbLoad: async (resourceId: string, window: InsightsWindow): Promise<MetricSeries[]> => {
    const query = windowQuery(window);
    query.set('periodSeconds', String(window.periodSeconds));
    return (
      await request<{ series: MetricSeries[] }>(
        `${INSIGHTS}/${encode(resourceId)}/db-load?${query.toString()}`,
      )
    ).series;
  },

  getTopDimensions: async (
    resourceId: string,
    group: TopDimensionGroup,
    window: InsightsWindow,
  ): Promise<DimensionKey[]> => {
    const query = windowQuery(window);
    query.set('group', group);
    return (
      await request<{ keys: DimensionKey[] }>(
        `${INSIGHTS}/${encode(resourceId)}/top?${query.toString()}`,
      )
    ).keys;
  },

  listIntegrations: async (): Promise<Integration[]> =>
    (await request<{ integrations: Integration[] }>(INTEGRATIONS)).integrations,

  getIntegration: async (name: string): Promise<Integration> =>
    (await request<{ integration: Integration }>(`${INTEGRATIONS}/${encode(name)}`)).integration,

  createIntegration: async (input: CreateIntegrationInput): Promise<Integration> =>
    (await request<{ integration: Integration }>(INTEGRATIONS, { method: 'POST', body: input }))
      .integration,

  modifyIntegration: async (name: string, input: ModifyIntegrationInput): Promise<Integration> =>
    (
      await request<{ integration: Integration }>(`${INTEGRATIONS}/${encode(name)}`, {
        method: 'PATCH',
        body: input,
      })
    ).integration,

  deleteIntegration: (name: string): Promise<void> =>
    request<void>(`${INTEGRATIONS}/${encode(name)}`, { method: 'DELETE' }),
};
