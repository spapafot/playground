import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { accessAnalyzerPaths } from './access-analyzer-paths';

const AccessAnalyzerPage = lazy(async () => ({
  default: (await import('./AccessAnalyzerPage')).AccessAnalyzerPage,
}));

export const accessAnalyzerRoutes: ServiceRoute[] = [
  {
    path: accessAnalyzerPaths.overview,
    component: AccessAnalyzerPage,
    pageTitle: () => 'IAM Access Analyzer for S3',
    breadcrumbs: () => [{ text: 'IAM Access Analyzer for S3', href: accessAnalyzerPaths.overview }],
  },
];
