import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { agentCorePaths } from '../agentcore-paths';
import { harnessPaths } from './harness-paths';
import { HarnessBreadcrumbs } from './HarnessBreadcrumbs';

const CreateHarnessPage = lazy(async () => ({
  default: (await import('./CreateHarnessPage')).CreateHarnessPage,
}));
const EditHarnessPage = lazy(async () => ({
  default: (await import('./EditHarnessPage')).EditHarnessPage,
}));
const HarnessDetailsPage = lazy(async () => ({
  default: (await import('./HarnessDetailsPage')).HarnessDetailsPage,
}));
const PlaygroundPage = lazy(async () => ({
  default: (await import('./PlaygroundPage')).PlaygroundPage,
}));

const AGENTS_CRUMB: Breadcrumb = { text: 'Agents', href: agentCorePaths.agents };
const PLAYGROUND_TITLE = 'Playground';
const CREATE_TITLE = 'Create Harness';
const EDIT_TITLE = 'Update';

function harnessId(params: RouteParams): string {
  return params.harnessId ?? '';
}

function harnessCrumb(params: RouteParams): Breadcrumb {
  const id = harnessId(params);
  return { text: id, href: harnessPaths.harness(id) };
}

/** The harness pages and the Playground, which tests harnesses. Static segments come first. */
export const harnessRoutes: ServiceRoute[] = [
  {
    path: harnessPaths.playground,
    component: PlaygroundPage,
    pageTitle: () => PLAYGROUND_TITLE,
    breadcrumbs: () => [AGENTS_CRUMB, { text: PLAYGROUND_TITLE, href: harnessPaths.playground }],
  },
  {
    path: harnessPaths.createHarness,
    component: CreateHarnessPage,
    pageTitle: () => CREATE_TITLE,
    breadcrumbs: () => [AGENTS_CRUMB, { text: CREATE_TITLE, href: harnessPaths.createHarness }],
    closesNavigation: true,
  },
  {
    path: harnessPaths.editHarnessPattern,
    component: EditHarnessPage,
    pageTitle: () => 'Update Harness',
    breadcrumbs: (params) => [
      AGENTS_CRUMB,
      harnessCrumb(params),
      { text: EDIT_TITLE, href: harnessPaths.editHarness(harnessId(params)) },
    ],
    closesNavigation: true,
    breadcrumbGroup: HarnessBreadcrumbs,
  },
  {
    path: harnessPaths.harnessPattern,
    component: HarnessDetailsPage,
    pageTitle: harnessId,
    breadcrumbs: (params) => [AGENTS_CRUMB, harnessCrumb(params)],
    breadcrumbGroup: HarnessBreadcrumbs,
  },
];
