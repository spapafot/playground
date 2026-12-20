import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { cloudwatchPaths } from '../cloudwatch-paths';
import { metricStreamPaths } from './metric-stream-paths';

const MetricStreamListPage = lazy(async () => ({
  default: (await import('./MetricStreamListPage')).MetricStreamListPage,
}));
const CreateMetricStreamPage = lazy(async () => ({
  default: (await import('./CreateMetricStreamPage')).CreateMetricStreamPage,
}));
const MetricStreamDetailPage = lazy(async () => ({
  default: (await import('./MetricStreamDetailPage')).MetricStreamDetailPage,
}));
const EditMetricStreamPage = lazy(async () => ({
  default: (await import('./EditMetricStreamPage')).EditMetricStreamPage,
}));

const STREAMS_BREADCRUMB: Breadcrumb = { text: 'Streams', href: cloudwatchPaths.metricStreams };

function streamName(params: RouteParams): string {
  return params.name ?? '';
}

function streamBreadcrumbs(params: RouteParams): Breadcrumb[] {
  return [
    STREAMS_BREADCRUMB,
    { text: streamName(params), href: metricStreamPaths.stream(streamName(params)) },
  ];
}

// The static "create" segment is registered before the ":name" parameter
export const METRIC_STREAM_ROUTES: ServiceRoute[] = [
  {
    path: metricStreamPaths.list,
    component: MetricStreamListPage,
    pageTitle: () => 'Metric streams',
    breadcrumbs: () => [STREAMS_BREADCRUMB],
  },
  {
    path: metricStreamPaths.create,
    component: CreateMetricStreamPage,
    pageTitle: () => 'Create metric stream',
    breadcrumbs: () => [
      STREAMS_BREADCRUMB,
      { text: 'Create metric stream', href: metricStreamPaths.create },
    ],
    closesNavigation: true,
  },
  {
    path: `${metricStreamPaths.list}/:name`,
    component: MetricStreamDetailPage,
    pageTitle: (params) => streamName(params),
    breadcrumbs: streamBreadcrumbs,
  },
  {
    path: `${metricStreamPaths.list}/:name/edit`,
    component: EditMetricStreamPage,
    pageTitle: (params) => `Edit ${streamName(params)}`,
    breadcrumbs: (params) => [
      ...streamBreadcrumbs(params),
      { text: 'Edit', href: metricStreamPaths.edit(streamName(params)) },
    ],
    closesNavigation: true,
  },
];
