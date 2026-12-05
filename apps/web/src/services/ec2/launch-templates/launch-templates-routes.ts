import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { ec2Paths } from '../ec2-paths';
import { launchTemplatePaths } from './launch-template-paths';

const LaunchTemplateListPage = lazy(async () => ({
  default: (await import('./LaunchTemplateListPage')).LaunchTemplateListPage,
}));
const CreateLaunchTemplatePage = lazy(async () => ({
  default: (await import('./CreateLaunchTemplatePage')).CreateLaunchTemplatePage,
}));
const LaunchTemplateDetailPage = lazy(async () => ({
  default: (await import('./LaunchTemplateDetailPage')).LaunchTemplateDetailPage,
}));
const CreateLaunchTemplateVersionPage = lazy(async () => ({
  default: (await import('./CreateLaunchTemplateVersionPage')).CreateLaunchTemplateVersionPage,
}));

const CREATE_VERSION_TITLE = 'Modify template (Create new version)';

const LAUNCH_TEMPLATES_BREADCRUMB: Breadcrumb = {
  text: 'Launch templates',
  href: ec2Paths.launchTemplates,
};

function launchTemplateIdOf(params: RouteParams): string {
  return params.launchTemplateId ?? '';
}

// Static segments such as "create" come before the routes with a parameter.
export const launchTemplatesRoutes: ServiceRoute[] = [
  {
    path: ec2Paths.launchTemplates,
    component: LaunchTemplateListPage,
    pageTitle: () => 'Launch templates',
    breadcrumbs: () => [LAUNCH_TEMPLATES_BREADCRUMB],
  },
  {
    path: ec2Paths.createLaunchTemplatePattern,
    component: CreateLaunchTemplatePage,
    pageTitle: () => 'Create launch template',
    breadcrumbs: () => [
      LAUNCH_TEMPLATES_BREADCRUMB,
      { text: 'Create launch template', href: ec2Paths.createLaunchTemplate() },
    ],
    closesNavigation: true,
  },
  {
    path: launchTemplatePaths.createVersionPattern,
    component: CreateLaunchTemplateVersionPage,
    pageTitle: () => CREATE_VERSION_TITLE,
    breadcrumbs: (params) => [
      LAUNCH_TEMPLATES_BREADCRUMB,
      {
        text: launchTemplateIdOf(params),
        href: ec2Paths.launchTemplate(launchTemplateIdOf(params)),
      },
      {
        text: CREATE_VERSION_TITLE,
        href: launchTemplatePaths.createVersion(launchTemplateIdOf(params)),
      },
    ],
    closesNavigation: true,
  },
  {
    path: ec2Paths.launchTemplatePattern,
    component: LaunchTemplateDetailPage,
    pageTitle: launchTemplateIdOf,
    breadcrumbs: (params) => [
      LAUNCH_TEMPLATES_BREADCRUMB,
      {
        text: launchTemplateIdOf(params),
        href: ec2Paths.launchTemplate(launchTemplateIdOf(params)),
      },
    ],
  },
];
