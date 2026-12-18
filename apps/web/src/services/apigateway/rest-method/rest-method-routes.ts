import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { apigatewayPaths } from '../apigateway-paths';
import {
  apiId,
  REST_API_CHROME,
  resourceId,
  restResourcesBreadcrumbs,
} from '../apigateway-route-chrome';

const MethodDetailPage = lazy(async () => ({
  default: (await import('../rest-api/MethodDetailPage')).MethodDetailPage,
}));
const EditMethodRequestPage = lazy(async () => ({
  default: (await import('./EditMethodRequestPage')).EditMethodRequestPage,
}));
const EditIntegrationRequestPage = lazy(async () => ({
  default: (await import('./EditIntegrationRequestPage')).EditIntegrationRequestPage,
}));
const MethodResponseFormPage = lazy(async () => ({
  default: (await import('./ResponseFormPages')).MethodResponseFormPage,
}));
const IntegrationResponseFormPage = lazy(async () => ({
  default: (await import('./ResponseFormPages')).IntegrationResponseFormPage,
}));

function httpMethod(params: RouteParams): string {
  return params.httpMethod ?? '';
}

function methodBreadcrumbs(params: RouteParams): Breadcrumb[] {
  return [
    ...restResourcesBreadcrumbs(params),
    {
      text: httpMethod(params),
      href: apigatewayPaths.restMethod(apiId(params), resourceId(params), httpMethod(params)),
    },
  ];
}

type MethodHref = (apiId: string, resourceId: string, httpMethod: string, code: string) => string;

/** A form page below one method: its title, crumbs and chrome. */
function methodFormRoute(
  path: string,
  component: ServiceRoute['component'],
  title: (params: RouteParams) => string,
  href: MethodHref,
): ServiceRoute {
  return {
    path,
    component,
    pageTitle: (params) => `${title(params)} | ${httpMethod(params)} | ${apiId(params)}`,
    breadcrumbs: (params) => [
      ...methodBreadcrumbs(params),
      {
        text: title(params),
        href: href(apiId(params), resourceId(params), httpMethod(params), params.statusCode ?? ''),
      },
    ],
    closesNavigation: true,
    ...REST_API_CHROME,
  };
}

/** The method page and its edit forms. Static segments come before the status code ones. */
export const REST_METHOD_ROUTES: ServiceRoute[] = [
  {
    path: apigatewayPaths.restMethodPattern,
    component: MethodDetailPage,
    pageTitle: (params) => `${httpMethod(params)} | Resources | ${apiId(params)}`,
    breadcrumbs: methodBreadcrumbs,
    ...REST_API_CHROME,
  },
  methodFormRoute(
    apigatewayPaths.restEditMethodRequestPattern,
    EditMethodRequestPage,
    () => 'Edit method request',
    apigatewayPaths.restEditMethodRequest,
  ),
  methodFormRoute(
    apigatewayPaths.restEditIntegrationRequestPattern,
    EditIntegrationRequestPage,
    () => 'Edit integration request',
    apigatewayPaths.restEditIntegrationRequest,
  ),
  methodFormRoute(
    apigatewayPaths.restCreateMethodResponsePattern,
    MethodResponseFormPage,
    () => 'Create method response',
    apigatewayPaths.restCreateMethodResponse,
  ),
  methodFormRoute(
    apigatewayPaths.restEditMethodResponsePattern,
    MethodResponseFormPage,
    (params) => `Edit method response ${params.statusCode ?? ''}`,
    apigatewayPaths.restEditMethodResponse,
  ),
  methodFormRoute(
    apigatewayPaths.restCreateIntegrationResponsePattern,
    IntegrationResponseFormPage,
    () => 'Create integration response',
    apigatewayPaths.restCreateIntegrationResponse,
  ),
  methodFormRoute(
    apigatewayPaths.restEditIntegrationResponsePattern,
    IntegrationResponseFormPage,
    (params) => `Edit integration response ${params.statusCode ?? ''}`,
    apigatewayPaths.restEditIntegrationResponse,
  ),
];
