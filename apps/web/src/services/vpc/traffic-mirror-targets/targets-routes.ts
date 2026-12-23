import { lazy } from 'react';

import { resourceRoutes } from '../resource-routes';
import { trafficMirrorTargetPaths } from '../vpc-paths';

const TrafficMirrorTargetListPage = lazy(async () => ({
  default: (await import('./TrafficMirrorTargetListPage')).TrafficMirrorTargetListPage,
}));
const TrafficMirrorTargetDetailPage = lazy(async () => ({
  default: (await import('./TrafficMirrorTargetDetailPage')).TrafficMirrorTargetDetailPage,
}));
const CreateTrafficMirrorTargetPage = lazy(async () => ({
  default: (await import('./CreateTrafficMirrorTargetPage')).CreateTrafficMirrorTargetPage,
}));

export const trafficMirrorTargetsRoutes = resourceRoutes({
  paths: trafficMirrorTargetPaths,
  listTitle: 'Traffic mirror targets',
  resourceType: 'traffic mirror target',
  list: TrafficMirrorTargetListPage,
  details: TrafficMirrorTargetDetailPage,
  create: CreateTrafficMirrorTargetPage,
});
