import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';

import type { Breadcrumb } from '../types';
import { apigatewayPaths } from './apigateway-paths';

/** How many characters of the API name the console keeps in the side navigation link. */
const NAV_NAME_LENGTH = 15;
/** Every API route's breadcrumbs start with "APIs", then the API itself. */
const API_CRUMB_INDEX = 1;

function link(text: string, href: string): SideNavigationProps.Link {
  return { type: 'link', text, href };
}

/**
 * The console's "API: <name cut to 15 characters>...(<id>)". Shorter names are kept whole
 * (convention, not captured), and only the ID shows while the name loads.
 */
export function formatApiNavText(apiId: string, apiName: string | undefined): string {
  if (apiName === undefined) return `API: ${apiId}`;
  const shownName =
    apiName.length > NAV_NAME_LENGTH ? `${apiName.slice(0, NAV_NAME_LENGTH)}...` : apiName;
  return `API: ${shownName}(${apiId})`;
}

/** The console's per-API navigation, with only the sections Playground has built. */
export function buildHttpApiNavItems(
  apiId: string,
  apiName: string | undefined,
): SideNavigationProps.Item[] {
  return [
    link('APIs', apigatewayPaths.apis),
    link('Custom domain names', apigatewayPaths.domainNames),
    link('Domain name access associations', apigatewayPaths.accessAssociations),
    link('VPC links', apigatewayPaths.vpcLinks),
    link('AgentCore targets', apigatewayPaths.agentCoreTargets),
    { type: 'divider' },
    link(formatApiNavText(apiId, apiName), apigatewayPaths.httpApi(apiId)),
    { type: 'divider' },
    {
      type: 'section',
      text: 'Develop',
      items: [
        link('Routes', apigatewayPaths.httpRoutes(apiId)),
        link('Authorization', apigatewayPaths.httpAuthorization(apiId)),
        link('Integrations', apigatewayPaths.httpIntegrations(apiId)),
        link('CORS', apigatewayPaths.httpCors(apiId)),
        link('Reimport', apigatewayPaths.httpReimport(apiId)),
        link('Export', apigatewayPaths.httpExport(apiId)),
      ],
    },
    { type: 'section', text: 'Deploy', items: [link('Stages', apigatewayPaths.httpStages(apiId))] },
    {
      type: 'section',
      text: 'Monitor',
      items: [
        link('Metrics', apigatewayPaths.httpMetrics(apiId)),
        link('Logging', apigatewayPaths.httpLogging(apiId)),
      ],
    },
    {
      type: 'section',
      text: 'Protect',
      items: [link('Throttling', apigatewayPaths.httpThrottling(apiId))],
    },
  ];
}

/** Built without a capture: the HTTP API pattern with the REST pages Playground has. */
export function buildRestApiNavItems(
  apiId: string,
  apiName: string | undefined,
): SideNavigationProps.Item[] {
  return [
    link('APIs', apigatewayPaths.apis),
    link('Custom domain names', apigatewayPaths.domainNames),
    link('Domain name access associations', apigatewayPaths.accessAssociations),
    link('VPC links', apigatewayPaths.vpcLinks),
    link('AgentCore targets', apigatewayPaths.agentCoreTargets),
    { type: 'divider' },
    link(formatApiNavText(apiId, apiName), apigatewayPaths.restApi(apiId)),
    { type: 'divider' },
    link('Resources', apigatewayPaths.restResources(apiId)),
    link('Stages', apigatewayPaths.restStages(apiId)),
    link('Authorizers', apigatewayPaths.restAuthorizers(apiId)),
    link('Models', apigatewayPaths.restModels(apiId)),
    link('API settings', apigatewayPaths.restSettings(apiId)),
  ];
}

/** Built without a capture: the sections Playground has for a WebSocket API. */
export function buildWebSocketApiNavItems(
  apiId: string,
  apiName: string | undefined,
): SideNavigationProps.Item[] {
  return [
    link('APIs', apigatewayPaths.apis),
    link('Custom domain names', apigatewayPaths.domainNames),
    link('Domain name access associations', apigatewayPaths.accessAssociations),
    link('VPC links', apigatewayPaths.vpcLinks),
    link('AgentCore targets', apigatewayPaths.agentCoreTargets),
    { type: 'divider' },
    link(formatApiNavText(apiId, apiName), apigatewayPaths.webSocketApi(apiId)),
    { type: 'divider' },
    link('Routes', apigatewayPaths.webSocketRoutes(apiId)),
    link('Authorizers', apigatewayPaths.webSocketAuthorizers(apiId)),
    link('Models', apigatewayPaths.webSocketModels(apiId)),
    link('Stages', apigatewayPaths.webSocketStages(apiId)),
    link('Metrics', apigatewayPaths.webSocketMetrics(apiId)),
    link('API settings', apigatewayPaths.webSocketSettings(apiId)),
  ];
}

/** Turns the API crumb, which holds the ID, into the console's "<name> (<id>)" once loaded. */
export function withApiNameCrumb(
  items: readonly Breadcrumb[],
  apiId: string,
  apiName: string | undefined,
): Breadcrumb[] {
  if (apiName === undefined) return [...items];
  return items.map((item, index) =>
    index === API_CRUMB_INDEX ? { ...item, text: `${apiName} (${apiId})` } : item,
  );
}
