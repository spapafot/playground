import type { Breadcrumb, RouteParams } from '../types';
import {
  HttpApiBreadcrumbs,
  HttpApiNavigation,
  RestApiBreadcrumbs,
  RestApiNavigation,
  WebSocketApiBreadcrumbs,
  WebSocketApiNavigation,
} from './ApiNavigation';
import { apigatewayPaths } from './apigateway-paths';

export const APIS_TITLE = 'APIs';
export const APIS_BREADCRUMB: Breadcrumb = { text: APIS_TITLE, href: apigatewayPaths.apis };
export const CREATE_API_BREADCRUMB: Breadcrumb = {
  text: 'Create API',
  href: apigatewayPaths.createApi,
};

export function apiId(params: RouteParams): string {
  return params.apiId ?? '';
}

/** The console links the API crumb ("<name> (<id>)", see HttpApiBreadcrumbs) to Routes. */
export function httpApiBreadcrumbs(params: RouteParams): Breadcrumb[] {
  return [
    APIS_BREADCRUMB,
    { text: apiId(params), href: apigatewayPaths.httpRoutes(apiId(params)) },
  ];
}

/** Every route inside one HTTP API shows the API's own side navigation and crumbs. */
export const HTTP_API_CHROME = {
  sideNavigation: HttpApiNavigation,
  breadcrumbGroup: HttpApiBreadcrumbs,
};
export const WEBSOCKET_API_CHROME = {
  sideNavigation: WebSocketApiNavigation,
  breadcrumbGroup: WebSocketApiBreadcrumbs,
};
export const REST_API_CHROME = {
  sideNavigation: RestApiNavigation,
  breadcrumbGroup: RestApiBreadcrumbs,
};

export function httpSectionBreadcrumbs(
  params: RouteParams,
  text: string,
  href: (id: string) => string,
): Breadcrumb[] {
  return [...httpApiBreadcrumbs(params), { text, href: href(apiId(params)) }];
}

export function restApiBreadcrumbs(params: RouteParams): Breadcrumb[] {
  return [
    APIS_BREADCRUMB,
    { text: apiId(params), href: apigatewayPaths.restResources(apiId(params)) },
  ];
}

export function restResourcesBreadcrumbs(params: RouteParams): Breadcrumb[] {
  return [
    ...restApiBreadcrumbs(params),
    { text: 'Resources', href: apigatewayPaths.restResources(apiId(params)) },
  ];
}

export function resourceId(params: RouteParams): string {
  return params.resourceId ?? '';
}
