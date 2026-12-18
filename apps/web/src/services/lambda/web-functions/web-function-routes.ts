import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { lambdaPaths } from '../lambda-paths';

const WebFunctionListPage = lazy(async () => ({
  default: (await import('./WebFunctionListPage')).WebFunctionListPage,
}));
const CreateWebFunctionPage = lazy(async () => ({
  default: (await import('./CreateWebFunctionPage')).CreateWebFunctionPage,
}));
const WebFunctionDetailPage = lazy(async () => ({
  default: (await import('./WebFunctionDetailPage')).WebFunctionDetailPage,
}));
const CreateRevisionPage = lazy(async () => ({
  default: (await import('./CreateRevisionPage')).CreateRevisionPage,
}));
const RevisionDetailPage = lazy(async () => ({
  default: (await import('./RevisionDetailPage')).RevisionDetailPage,
}));
const CreateEndpointPage = lazy(async () => ({
  default: (await import('./EndpointFormPages')).CreateEndpointPage,
}));
const EditEndpointPage = lazy(async () => ({
  default: (await import('./EndpointFormPages')).EditEndpointPage,
}));

type Page = LazyExoticComponent<ComponentType>;

const WEB_FUNCTIONS: Breadcrumb = { text: 'Web Functions', href: lambdaPaths.webFunctions };

function functionCrumb({ webFunction = '' }: RouteParams): Breadcrumb {
  return { text: webFunction, href: lambdaPaths.webFunction(webFunction) };
}

/** A page inside one Web Function: Web Functions > function > page. */
function functionChildRoute(
  path: string,
  component: Page,
  crumb: (params: RouteParams) => Breadcrumb,
): ServiceRoute {
  return {
    path,
    component,
    pageTitle: (params) => `${crumb(params).text} | ${params.webFunction ?? ''}`,
    breadcrumbs: (params) => [WEB_FUNCTIONS, functionCrumb(params), crumb(params)],
    closesNavigation: true,
  };
}

export const WEB_FUNCTION_ROUTES: ServiceRoute[] = [
  {
    path: lambdaPaths.webFunctions,
    component: WebFunctionListPage,
    pageTitle: () => WEB_FUNCTIONS.text,
    breadcrumbs: () => [WEB_FUNCTIONS],
  },
  {
    path: lambdaPaths.createWebFunction,
    component: CreateWebFunctionPage,
    pageTitle: () => `Create Web Function | ${WEB_FUNCTIONS.text}`,
    breadcrumbs: () => [
      WEB_FUNCTIONS,
      { text: 'Create Web Function', href: lambdaPaths.createWebFunction },
    ],
    closesNavigation: true,
  },
  {
    path: lambdaPaths.webFunctionPattern,
    component: WebFunctionDetailPage,
    pageTitle: (params) => `${params.webFunction ?? ''} | ${WEB_FUNCTIONS.text}`,
    breadcrumbs: (params) => [WEB_FUNCTIONS, functionCrumb(params)],
  },
  functionChildRoute(
    lambdaPaths.createWebRevisionPattern,
    CreateRevisionPage,
    ({ webFunction = '' }) => ({
      text: 'Create revision',
      href: lambdaPaths.createWebRevision(webFunction),
    }),
  ),
  functionChildRoute(
    lambdaPaths.webRevisionPattern,
    RevisionDetailPage,
    ({ webFunction = '', revision = '' }) => ({
      text: revision,
      href: lambdaPaths.webRevision(webFunction, revision),
    }),
  ),
  functionChildRoute(
    lambdaPaths.createWebEndpointPattern,
    CreateEndpointPage,
    ({ webFunction = '' }) => ({
      text: 'Create endpoint',
      href: lambdaPaths.createWebEndpoint(webFunction),
    }),
  ),
  functionChildRoute(
    lambdaPaths.editWebEndpointPattern,
    EditEndpointPage,
    ({ webFunction = '', endpoint = '' }) => ({
      text: `Edit ${endpoint}`,
      href: lambdaPaths.editWebEndpoint(webFunction, endpoint),
    }),
  ),
];
