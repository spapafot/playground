import type { ComponentType, LazyExoticComponent } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../types';
import { lambdaPaths, QUALIFIER_SEARCH_PARAM } from './lambda-paths';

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

export function versionBreadcrumb(functionName: string, version: string): Breadcrumb {
  return { text: `Version ${version}`, href: lambdaPaths.version(functionName, version) };
}

const VERSION_PATTERN = /^\d+$/;

/** The "Version <n>" crumb of a form that works on a published version (?qualifier=<number>). */
export function qualifierBreadcrumbs(
  functionName: string,
  searchParams: URLSearchParams,
): Breadcrumb[] {
  const version = searchParams.get(QUALIFIER_SEARCH_PARAM) ?? '';
  return VERSION_PATTERN.test(version) ? [versionBreadcrumb(functionName, version)] : [];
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
    // A form that works on a published version (?qualifier=<number>) sits under its page
    breadcrumbs: (params, searchParams) => {
      const name = functionNameOf(params);
      return [
        ...functionBreadcrumbs(params),
        ...qualifierBreadcrumbs(name, searchParams),
        { text: title, href: href(name) },
      ];
    },
    closesNavigation: true,
  };
}
