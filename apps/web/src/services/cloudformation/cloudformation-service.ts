import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition } from '../types';
import {
  CLOUDFORMATION_BASE_PATH,
  cloudformationPaths,
  nameFromId,
  TAB_SEARCH_PARAM,
} from './cloudformation-paths';
import { NESTED_SEARCH_PARAM, STATUS_SEARCH_PARAM } from './stacks/stack-list';

const StacksPage = lazy(async () => ({
  default: (await import('./stacks/StacksPage')).StacksPage,
}));
const CreateStackPage = lazy(async () => ({
  default: (await import('./create/CreateStackPage')).CreateStackPage,
}));
const StackPage = lazy(async () => ({
  default: (await import('./stack/StackPage')).StackPage,
}));
const UpdateStackPage = lazy(async () => ({
  default: (await import('./update/UpdateStackPage')).UpdateStackPage,
}));
const CreateChangeSetPage = lazy(async () => ({
  default: (await import('./change-set/CreateChangeSetPage')).CreateChangeSetPage,
}));
const ChangeSetPage = lazy(async () => ({
  default: (await import('./change-set/ChangeSetPage')).ChangeSetPage,
}));
const DriftPage = lazy(async () => ({
  default: (await import('./drift/DriftPage')).DriftPage,
}));
const ExportsPage = lazy(async () => ({
  default: (await import('./exports/ExportsPage')).ExportsPage,
}));

const CREATE_TITLE = 'Create stack';
const UPDATE_TITLE = 'Update stack';
const CREATE_CHANGE_SET_TITLE = 'Create change set';
const DRIFTS_TITLE = 'Drifts';
const EXPORTS_TITLE = 'Exports';
const STACKS_BREADCRUMB: Breadcrumb = { text: 'Stacks', href: cloudformationPaths.stacks };

function stackIdOf(params: RouteParams): string {
  return params.stackId ?? '';
}

function stackBreadcrumbs(params: RouteParams, ...pages: Breadcrumb[]): Breadcrumb[] {
  const stackId = stackIdOf(params);
  return [
    STACKS_BREADCRUMB,
    { text: nameFromId(stackId), href: cloudformationPaths.stack(stackId) },
    ...pages,
  ];
}

export const cloudformationService: ServiceDefinition = {
  id: 'cloudformation',
  name: 'CloudFormation',
  fullName: 'CloudFormation',
  documentTitleName: 'CloudFormation',
  description: 'Create and manage resources with templates',
  category: 'Management & Governance',
  icon: SERVICE_ICONS.cloudformation,
  basePath: CLOUDFORMATION_BASE_PATH,
  homePath: cloudformationPaths.stacks,
  navItems: [
    { type: 'link', text: 'Stacks', href: cloudformationPaths.stacks },
    { type: 'link', text: EXPORTS_TITLE, href: cloudformationPaths.exports },
  ],
  routes: [
    {
      path: cloudformationPaths.stacks,
      component: StacksPage,
      pageTitle: () => 'Stack',
      breadcrumbs: () => [STACKS_BREADCRUMB],
    },
    {
      path: cloudformationPaths.createStack,
      component: CreateStackPage,
      pageTitle: () => CREATE_TITLE,
      breadcrumbs: () => [
        STACKS_BREADCRUMB,
        { text: CREATE_TITLE, href: cloudformationPaths.createStack },
      ],
      closesNavigation: true,
    },
    {
      path: cloudformationPaths.stackPattern,
      component: StackPage,
      // The list beside the stack stays when another stack is chosen in it
      innerParams: ['stackId', TAB_SEARCH_PARAM, STATUS_SEARCH_PARAM, NESTED_SEARCH_PARAM],
      pageTitle: (params) => `Stack ${nameFromId(stackIdOf(params))}`,
      breadcrumbs: (params) => stackBreadcrumbs(params),
      closesNavigation: true,
    },
    {
      path: cloudformationPaths.updateStackPattern,
      component: UpdateStackPage,
      pageTitle: () => UPDATE_TITLE,
      breadcrumbs: (params) =>
        stackBreadcrumbs(params, {
          text: UPDATE_TITLE,
          href: cloudformationPaths.updateStack(stackIdOf(params)),
        }),
      closesNavigation: true,
    },
    {
      path: cloudformationPaths.driftPattern,
      component: DriftPage,
      pageTitle: () => DRIFTS_TITLE,
      breadcrumbs: (params) =>
        stackBreadcrumbs(params, {
          text: DRIFTS_TITLE,
          href: cloudformationPaths.drift(stackIdOf(params)),
        }),
    },
    {
      path: cloudformationPaths.createChangeSetPattern,
      component: CreateChangeSetPage,
      pageTitle: () => CREATE_CHANGE_SET_TITLE,
      breadcrumbs: (params) =>
        stackBreadcrumbs(params, {
          text: CREATE_CHANGE_SET_TITLE,
          href: cloudformationPaths.createChangeSet(stackIdOf(params)),
        }),
      closesNavigation: true,
    },
    {
      path: cloudformationPaths.changeSetPattern,
      component: ChangeSetPage,
      innerParams: [TAB_SEARCH_PARAM],
      pageTitle: () => 'Change set details',
      breadcrumbs: (params) => {
        const changeSetId = params.changeSetId ?? '';
        return stackBreadcrumbs(params, {
          text: `Change sets: ${nameFromId(changeSetId)}`,
          href: cloudformationPaths.changeSet(stackIdOf(params), changeSetId),
        });
      },
      closesNavigation: true,
    },
    {
      path: cloudformationPaths.exports,
      component: ExportsPage,
      pageTitle: () => EXPORTS_TITLE,
      breadcrumbs: () => [{ text: EXPORTS_TITLE, href: cloudformationPaths.exports }],
    },
  ],
};
