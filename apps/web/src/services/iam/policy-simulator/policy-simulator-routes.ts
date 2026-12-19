import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { iamPaths } from '../iam-paths';

const PolicySimulatorPage = lazy(async () => ({
  default: (await import('./PolicySimulatorPage')).PolicySimulatorPage,
}));

export const POLICY_SIMULATOR_TITLE = 'Policy simulator';

export const POLICY_SIMULATOR_ROUTES: ServiceRoute[] = [
  {
    path: iamPaths.policySimulator,
    component: PolicySimulatorPage,
    pageTitle: () => POLICY_SIMULATOR_TITLE,
    breadcrumbs: () => [{ text: POLICY_SIMULATOR_TITLE, href: iamPaths.policySimulator }],
  },
];
