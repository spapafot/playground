import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';
import { describe, expect, it } from 'vitest';

import {
  buildHttpApiNavItems,
  buildRestApiNavItems,
  buildWebSocketApiNavItems,
  formatApiNavText,
  withApiNameCrumb,
} from './api-navigation-model';

const API_ID = 'a1b2c3d4e5';
const HTTP_API_PATH = `/apigateway/apis/http/${API_ID}`;
const REST_API_PATH = `/apigateway/apis/rest/${API_ID}`;

function collectLinks(
  items: readonly SideNavigationProps.Item[],
): { text: string; href: string }[] {
  return items.flatMap((item) => [
    ...(item.type === 'link' ? [{ text: item.text, href: item.href }] : []),
    ...('items' in item ? collectLinks(item.items) : []),
  ]);
}

describe('formatApiNavText', () => {
  it('should cut a long API name to 15 characters, as the console does', () => {
    expect(formatApiNavText(API_ID, 'orders-service-production')).toBe(
      `API: orders-service-...(${API_ID})`,
    );
  });

  it('should keep a name of up to 15 characters whole', () => {
    expect(formatApiNavText(API_ID, 'orders-api')).toBe(`API: orders-api(${API_ID})`);
  });

  it('should show only the ID while the name loads', () => {
    expect(formatApiNavText(API_ID, undefined)).toBe(`API: ${API_ID}`);
  });
});

describe('buildHttpApiNavItems', () => {
  it('should list the built sections of the API under the console section names', () => {
    // Act
    const items = buildHttpApiNavItems(API_ID, 'orders-api');

    // Assert
    expect(items.map((item) => ('text' in item ? item.text : '---'))).toEqual([
      'APIs',
      'Custom domain names',
      'Domain name access associations',
      'VPC links',
      'AgentCore targets',
      '---',
      `API: orders-api(${API_ID})`,
      '---',
      'Develop',
      'Deploy',
      'Monitor',
      'Protect',
    ]);
    expect(collectLinks(items)).toEqual([
      { text: 'APIs', href: '/apigateway/apis' },
      { text: 'Custom domain names', href: '/apigateway/domain-names' },
      {
        text: 'Domain name access associations',
        href: '/apigateway/domain-name-access-associations',
      },
      { text: 'VPC links', href: '/apigateway/vpc-links' },
      { text: 'AgentCore targets', href: '/apigateway/agentcore-targets' },
      { text: `API: orders-api(${API_ID})`, href: HTTP_API_PATH },
      { text: 'Routes', href: `${HTTP_API_PATH}/routes` },
      { text: 'Authorization', href: `${HTTP_API_PATH}/authorization` },
      { text: 'Integrations', href: `${HTTP_API_PATH}/integrations` },
      { text: 'CORS', href: `${HTTP_API_PATH}/cors` },
      { text: 'Reimport', href: `${HTTP_API_PATH}/reimport` },
      { text: 'Export', href: `${HTTP_API_PATH}/export` },
      { text: 'Stages', href: `${HTTP_API_PATH}/stages` },
      { text: 'Metrics', href: `${HTTP_API_PATH}/metrics` },
      { text: 'Logging', href: `${HTTP_API_PATH}/logging` },
      { text: 'Throttling', href: `${HTTP_API_PATH}/throttling` },
    ]);
  });
});

describe('buildRestApiNavItems', () => {
  it('should link the API to its bare path so no two links share an href', () => {
    // Act
    const links = collectLinks(buildRestApiNavItems(API_ID, 'pets-api'));

    // Assert
    expect(links).toEqual([
      { text: 'APIs', href: '/apigateway/apis' },
      { text: 'Custom domain names', href: '/apigateway/domain-names' },
      {
        text: 'Domain name access associations',
        href: '/apigateway/domain-name-access-associations',
      },
      { text: 'VPC links', href: '/apigateway/vpc-links' },
      { text: 'AgentCore targets', href: '/apigateway/agentcore-targets' },
      { text: `API: pets-api(${API_ID})`, href: REST_API_PATH },
      { text: 'Resources', href: `${REST_API_PATH}/resources` },
      { text: 'Stages', href: `${REST_API_PATH}/stages` },
      { text: 'Authorizers', href: `${REST_API_PATH}/authorizers` },
      { text: 'Models', href: `${REST_API_PATH}/models` },
      { text: 'API settings', href: `${REST_API_PATH}/settings` },
    ]);
    expect(new Set(links.map((link) => link.href)).size).toBe(links.length);
  });
});

describe('buildWebSocketApiNavItems', () => {
  it('should list the routes, authorizers, models, stages, metrics and settings of the API after the service links', () => {
    // Act
    const links = collectLinks(buildWebSocketApiNavItems(API_ID, 'chat'));

    // Assert
    const apiPath = `/apigateway/apis/websocket/${API_ID}`;
    expect(links.slice(-7)).toEqual([
      { text: `API: chat(${API_ID})`, href: apiPath },
      { text: 'Routes', href: `${apiPath}/routes` },
      { text: 'Authorizers', href: `${apiPath}/authorizers` },
      { text: 'Models', href: `${apiPath}/models` },
      { text: 'Stages', href: `${apiPath}/stages` },
      { text: 'Metrics', href: `${apiPath}/metrics` },
      { text: 'API settings', href: `${apiPath}/settings` },
    ]);
  });
});

describe('withApiNameCrumb', () => {
  const crumbs = [
    { text: 'APIs', href: '/apigateway/apis' },
    { text: API_ID, href: `${HTTP_API_PATH}/routes` },
    { text: 'CORS', href: `${HTTP_API_PATH}/cors` },
  ];

  it('should name the API crumb "<name> (<id>)" once the API loads', () => {
    expect(withApiNameCrumb(crumbs, API_ID, 'orders-api').map((crumb) => crumb.text)).toEqual([
      'APIs',
      `orders-api (${API_ID})`,
      'CORS',
    ]);
  });

  it('should keep the ID while the API loads', () => {
    expect(withApiNameCrumb(crumbs, API_ID, undefined)).toEqual(crumbs);
  });
});
