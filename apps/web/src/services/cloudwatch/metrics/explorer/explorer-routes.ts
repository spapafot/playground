import { lazy } from 'react';

import type { ServiceRoute } from '../../../types';
import { cloudwatchPaths } from '../../cloudwatch-paths';

const MetricsExplorerPage = lazy(async () => ({
  default: (await import('./MetricsExplorerPage')).MetricsExplorerPage,
}));

export const EXPLORER_ROUTES: ServiceRoute[] = [
  {
    path: cloudwatchPaths.metricsExplorer,
    component: MetricsExplorerPage,
    pageTitle: () => 'Metrics Explorer',
    breadcrumbs: () => [{ text: 'Explorer', href: cloudwatchPaths.metricsExplorer }],
  },
];
