import { lazy } from 'react';

import type { Breadcrumb, ServiceRoute } from '../../types';
import { ec2Paths } from '../ec2-paths';

const LaunchInstancePage = lazy(async () => ({
  default: (await import('./LaunchInstancePage')).LaunchInstancePage,
}));

const INSTANCES_BREADCRUMB: Breadcrumb = { text: 'Instances', href: ec2Paths.instances };

// ec2-service.ts registers these before the instances routes: "launch" would match :instanceId
export const launchRoutes: ServiceRoute[] = [
  {
    path: ec2Paths.launchInstancePattern,
    component: LaunchInstancePage,
    pageTitle: () => 'Launch an instance',
    breadcrumbs: () => [
      INSTANCES_BREADCRUMB,
      { text: 'Launch an instance', href: ec2Paths.launchInstance() },
    ],
    closesNavigation: true,
  },
];
