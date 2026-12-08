import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { ecsPaths } from '../ecs-paths';

const TaskDefinitionsPage = lazy(async () => ({
  default: (await import('./TaskDefinitionsPage')).TaskDefinitionsPage,
}));
const CreateTaskDefinitionPage = lazy(async () => ({
  default: (await import('./form/CreateTaskDefinitionPage')).CreateTaskDefinitionPage,
}));
const FamilyPage = lazy(async () => ({
  default: (await import('./FamilyPage')).FamilyPage,
}));
const RevisionPage = lazy(async () => ({
  default: (await import('./revision/RevisionPage')).RevisionPage,
}));
const CreateRevisionPage = lazy(async () => ({
  default: (await import('./form/CreateRevisionPage')).CreateRevisionPage,
}));

const TASK_DEFINITIONS_TITLE = 'Task definitions';
const CREATE_TITLE = 'Create task definition';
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

// Task definition families and revisions. Static segments come before parameters. The create
// pages keep the side navigation open, as the captured Create new task definition does.
export const taskDefinitionsRoutes: ServiceRoute[] = [
  {
    path: ecsPaths.taskDefinitions,
    component: TaskDefinitionsPage,
    pageTitle: () => TASK_DEFINITIONS_TITLE,
    breadcrumbs: () => [TASK_DEFINITIONS_BREADCRUMB],
  },
  {
    path: ecsPaths.createTaskDefinition,
    component: CreateTaskDefinitionPage,
    pageTitle: () => CREATE_TITLE,
    breadcrumbs: () => [{ text: CREATE_TITLE, href: ecsPaths.createTaskDefinition }],
  },
  {
    path: ecsPaths.taskDefinitionFamilyPattern,
    component: FamilyPage,
    pageTitle: familyOf,
    breadcrumbs: familyBreadcrumbs,
  },
  {
    path: ecsPaths.revisionPattern,
    component: RevisionPage,
    pageTitle: (params) => `${familyOf(params)}:${revisionOf(params)}`,
    breadcrumbs: revisionBreadcrumbs,
  },
  {
    path: ecsPaths.createRevisionPattern,
    component: CreateRevisionPage,
    pageTitle: () => CREATE_REVISION_TITLE,
    breadcrumbs: (params) => [
      ...revisionBreadcrumbs(params),
      {
        text: CREATE_REVISION_TITLE,
        href: ecsPaths.createRevision(familyOf(params), revisionOf(params)),
      },
    ],
  },
];
