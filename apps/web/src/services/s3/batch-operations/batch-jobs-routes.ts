import { lazy } from 'react';

import type { Breadcrumb, ServiceRoute } from '../../types';
import { batchJobPaths } from './batch-jobs-paths';

const BatchJobListPage = lazy(async () => ({
  default: (await import('./BatchJobListPage')).BatchJobListPage,
}));
const CreateBatchJobPage = lazy(async () => ({
  default: (await import('./create/CreateBatchJobPage')).CreateBatchJobPage,
}));
const BatchJobPage = lazy(async () => ({
  default: (await import('./BatchJobPage')).BatchJobPage,
}));

const LIST_BREADCRUMB: Breadcrumb = { text: 'Batch Operations', href: batchJobPaths.list };

export const batchJobRoutes: ServiceRoute[] = [
  {
    path: batchJobPaths.list,
    component: BatchJobListPage,
    pageTitle: () => 'Batch Operations',
    breadcrumbs: () => [LIST_BREADCRUMB],
  },
  {
    path: batchJobPaths.create,
    component: CreateBatchJobPage,
    pageTitle: () => 'Create job',
    breadcrumbs: () => [LIST_BREADCRUMB, { text: 'Create job', href: batchJobPaths.create }],
    closesNavigation: true,
  },
  {
    path: batchJobPaths.detailPattern,
    component: BatchJobPage,
    pageTitle: (params) => `${params.job ?? ''} - S3 Batch Operations job`,
    breadcrumbs: (params) => [
      LIST_BREADCRUMB,
      { text: params.job ?? '', href: batchJobPaths.detail(params.job ?? '') },
    ],
  },
];
