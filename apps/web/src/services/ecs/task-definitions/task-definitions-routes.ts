import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { ecsPaths } from '../ecs-paths';

const NotBuiltPage = lazy(async () => ({
  default: (await import('../NotBuiltPage')).NotBuiltPage,
}));

const TASK_DEFINITIONS_TITLE = 'Task definitions';
const CREATE_TITLE = 'Create new task definition';
const CREATE_REVISION_TITLE = 'Create new revision';
const TASK_DEFINITIONS_BREADCRUMB: Breadcrumb = {
  text: TASK_DEFINITIONS_TITLE,
  href: ecsPaths.taskDefinitions,
};

function familyOf(params: RouteParams): string {
  return params.family ?? '';
}

function revisionOf(params: RouteParams): string {
  return params.revision ?? '';
}

function familyBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const family = familyOf(params);
  return [
    TASK_DEFINITIONS_BREADCRUMB,
    { text: family, href: ecsPaths.taskDefinitionFamily(family) },
  ];
}

function revisionBreadcrumbs(params: RouteParams): Breadcrumb[] {
  return [
    ...familyBreadcrumbs(params),
    {
      text: `Revision ${revisionOf(params)}`,
      href: ecsPaths.revision(familyOf(params), revisionOf(params)),
    },
  ];
}

// Task definition families and revisions. Static segments come before parameters.
export const taskDefinitionsRoutes: ServiceRoute[] = [
  {
    path: ecsPaths.taskDefinitions,
    component: NotBuiltPage,
    pageTitle: () => TASK_DEFINITIONS_TITLE,
    breadcrumbs: () => [TASK_DEFINITIONS_BREADCRUMB],
  },
  {
    path: ecsPaths.createTaskDefinition,
    component: NotBuiltPage,
    pageTitle: () => CREATE_TITLE,
    breadcrumbs: () => [
      TASK_DEFINITIONS_BREADCRUMB,
      { text: CREATE_TITLE, href: ecsPaths.createTaskDefinition },
    ],
    closesNavigation: true,
  },
  {
    path: ecsPaths.taskDefinitionFamilyPattern,
    component: NotBuiltPage,
    pageTitle: familyOf,
    breadcrumbs: familyBreadcrumbs,
  },
  {
    path: ecsPaths.revisionPattern,
    component: NotBuiltPage,
    pageTitle: (params) => `${familyOf(params)}:${revisionOf(params)}`,
    breadcrumbs: revisionBreadcrumbs,
  },
  {
    path: ecsPaths.createRevisionPattern,
    component: NotBuiltPage,
    pageTitle: () => CREATE_REVISION_TITLE,
    breadcrumbs: (params) => [
      ...revisionBreadcrumbs(params),
      {
        text: CREATE_REVISION_TITLE,
        href: ecsPaths.createRevision(familyOf(params), revisionOf(params)),
      },
    ],
    closesNavigation: true,
  },
];
