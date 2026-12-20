import { lazy } from 'react';

import type { ServiceRoute } from '../../../types';
import { cloudwatchPaths } from '../../cloudwatch-paths';

const QueryStudioPage = lazy(async () => ({
  default: (await import('./QueryStudioPage')).QueryStudioPage,
}));

export const QUERY_STUDIO_ROUTES: ServiceRoute[] = [
  {
    path: cloudwatchPaths.queryStudio,
    component: QueryStudioPage,
    pageTitle: () => 'Query Studio',
    breadcrumbs: () => [{ text: 'Query Studio', href: cloudwatchPaths.queryStudio }],
  },
];
