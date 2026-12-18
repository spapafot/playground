import type { ComponentType, LazyExoticComponent } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../types';
import { lambdaPaths } from './lambda-paths';

// The console now calls Lambda functions "Event Functions" in its list, nav and titles
export const FUNCTIONS_TITLE = 'Event Functions';
export const FUNCTIONS_BREADCRUMB: Breadcrumb = {
  text: FUNCTIONS_TITLE,
  href: lambdaPaths.functions,
};

export function functionNameOf(params: RouteParams): string {
  return params.name ?? '';
}

/** The execution name from "...:function:<name>:<qualifier>/durable-execution/<execution>/<id>". */
export function executionNameOf(params: RouteParams): string {
  return params.executionArn?.split('/').at(-2) ?? '';
}

export function functionBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const name = functionNameOf(params);
  return [FUNCTIONS_BREADCRUMB, { text: name, href: lambdaPaths.function(name) }];
}

/** A form page under a function, such as "Edit basic settings". */
export function functionFormRoute(
  path: string,
  component: LazyExoticComponent<ComponentType>,
  title: string,
  href: (functionName: string) => string,
): ServiceRoute {
  return {
    path,
    component,
    pageTitle: (params) => `${title} | ${functionNameOf(params)} | ${FUNCTIONS_TITLE}`,
    breadcrumbs: (params) => [
      ...functionBreadcrumbs(params),
      { text: title, href: href(functionNameOf(params)) },
    ],
    closesNavigation: true,
  };
}
