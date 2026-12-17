import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../types';
import { lambdaPaths } from './lambda-paths';

const CodeSigningConfigListPage = lazy(async () => ({
  default: (await import('./code-signing/CodeSigningConfigListPage')).CodeSigningConfigListPage,
}));
const CodeSigningConfigDetailPage = lazy(async () => ({
  default: (await import('./code-signing/CodeSigningConfigDetailPage')).CodeSigningConfigDetailPage,
}));
const CreateCodeSigningConfigPage = lazy(async () => ({
  default: (await import('./code-signing/CodeSigningConfigFormPages')).CreateCodeSigningConfigPage,
}));
const EditCodeSigningConfigPage = lazy(async () => ({
  default: (await import('./code-signing/CodeSigningConfigFormPages')).EditCodeSigningConfigPage,
}));

type Page = LazyExoticComponent<ComponentType>;

function listRoute(crumb: Breadcrumb, component: Page): ServiceRoute {
  return {
    path: crumb.href,
    component,
    pageTitle: () => crumb.text,
    breadcrumbs: () => [crumb],
  };
}

/** A page under a list: its title and crumb come from the route's params. */
function childRoute(
  list: Breadcrumb,
  path: string,
  component: Page,
  crumb: (params: RouteParams) => Breadcrumb,
  closesNavigation = false,
): ServiceRoute {
  return {
    path,
    component,
    pageTitle: (params) => `${crumb(params).text} | ${list.text}`,
    breadcrumbs: (params) => [list, crumb(params)],
    closesNavigation,
  };
}

/** The ID at the end of an ARN, for crumbs. */
function idFromArn(arn = ''): string {
  return arn.split(/[:/]/).pop() ?? arn;
}

const CODE_SIGNING: Breadcrumb = {
  text: 'Code signing configurations',
  href: lambdaPaths.codeSigningConfigs,
};

/** The resources of the side navigation next to functions. Static segments come before params. */
export const RESOURCE_ROUTES: ServiceRoute[] = [
  listRoute(CODE_SIGNING, CodeSigningConfigListPage),
  childRoute(
    CODE_SIGNING,
    lambdaPaths.createCodeSigningConfig,
    CreateCodeSigningConfigPage,
    () => ({
      text: 'Create code signing configuration',
      href: lambdaPaths.createCodeSigningConfig,
    }),
    true,
  ),
  childRoute(
    CODE_SIGNING,
    lambdaPaths.codeSigningConfigPattern,
    CodeSigningConfigDetailPage,
    ({ arn = '' }) => ({ text: idFromArn(arn), href: lambdaPaths.codeSigningConfig(arn) }),
  ),
  childRoute(
    CODE_SIGNING,
    lambdaPaths.editCodeSigningConfigPattern,
    EditCodeSigningConfigPage,
    ({ arn = '' }) => ({
      text: `Edit ${idFromArn(arn)}`,
      href: lambdaPaths.editCodeSigningConfig(arn),
    }),
    true,
  ),
];
