import { lazy } from 'react';

import { resourceRoutes } from '../resource-routes';
import { trafficMirrorFilterPaths } from '../vpc-paths';

const TrafficMirrorFilterListPage = lazy(async () => ({
  default: (await import('./TrafficMirrorFilterListPage')).TrafficMirrorFilterListPage,
}));
const TrafficMirrorFilterDetailPage = lazy(async () => ({
  default: (await import('./TrafficMirrorFilterDetailPage')).TrafficMirrorFilterDetailPage,
}));
const CreateTrafficMirrorFilterPage = lazy(async () => ({
  default: (await import('./CreateTrafficMirrorFilterPage')).CreateTrafficMirrorFilterPage,
}));

export const trafficMirrorFiltersRoutes = resourceRoutes({
  paths: trafficMirrorFilterPaths,
  listTitle: 'Traffic mirror filters',
  resourceType: 'traffic mirror filter',
  list: TrafficMirrorFilterListPage,
  details: TrafficMirrorFilterDetailPage,
  create: CreateTrafficMirrorFilterPage,
});
