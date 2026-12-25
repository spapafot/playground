import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { bedrockPageRoute } from '../bedrock-route-helpers';
import { promptPaths } from './prompt-paths';
import { PromptBreadcrumbs } from './PromptBreadcrumbs';

const PromptListPage = lazy(async () => ({
  default: (await import('./PromptListPage')).PromptListPage,
}));
const CreatePromptPage = lazy(async () => ({
  default: (await import('./CreatePromptPage')).CreatePromptPage,
}));
const PromptDetailsPage = lazy(async () => ({
  default: (await import('./PromptDetailsPage')).PromptDetailsPage,
}));
const PromptBuilderPage = lazy(async () => ({
  default: (await import('./builder/PromptBuilderPage')).PromptBuilderPage,
}));
const PromptVersionPage = lazy(async () => ({
  default: (await import('./PromptVersionPage')).PromptVersionPage,
}));

const LIST_TITLE = 'Prompt Management';
const LIST_CRUMB: Breadcrumb = { text: LIST_TITLE, href: promptPaths.list };

function promptIdOf(params: RouteParams): string {
  return params.promptId ?? '';
}

/** "Prompt Management" > the prompt (its id until PromptBreadcrumbs swaps in the name). */
function promptCrumbs(params: RouteParams): Breadcrumb[] {
  const promptId = promptIdOf(params);
  return [LIST_CRUMB, { text: promptId, href: promptPaths.prompt(promptId) }];
}

/** Static segments come before the :promptId param. */
export const promptRoutes: ServiceRoute[] = [
  bedrockPageRoute({ path: promptPaths.list, component: PromptListPage, title: LIST_TITLE }),
  {
    path: promptPaths.create,
    component: CreatePromptPage,
    pageTitle: () => 'Create prompt',
    breadcrumbs: () => [LIST_CRUMB, { text: 'Create prompt', href: promptPaths.create }],
    closesNavigation: true,
  },
  {
    path: promptPaths.promptPattern,
    component: PromptDetailsPage,
    pageTitle: (params) => `${promptIdOf(params)} | ${LIST_TITLE}`,
    breadcrumbs: promptCrumbs,
    breadcrumbGroup: PromptBreadcrumbs,
  },
  {
    path: promptPaths.builderPattern,
    component: PromptBuilderPage,
    pageTitle: (params) => `Prompt builder | ${promptIdOf(params)} | ${LIST_TITLE}`,
    breadcrumbs: (params) => [
      ...promptCrumbs(params),
      { text: 'Prompt builder', href: promptPaths.builder(promptIdOf(params)) },
    ],
    breadcrumbGroup: PromptBreadcrumbs,
    closesNavigation: true,
  },
  {
    path: promptPaths.versionPattern,
    component: PromptVersionPage,
    pageTitle: (params) =>
      `Version ${params.version ?? ''} | ${promptIdOf(params)} | ${LIST_TITLE}`,
    breadcrumbs: (params) => [
      ...promptCrumbs(params),
      {
        text: `Version ${params.version ?? ''}`,
        href: promptPaths.version(promptIdOf(params), params.version ?? ''),
      },
    ],
    breadcrumbGroup: PromptBreadcrumbs,
  },
];
