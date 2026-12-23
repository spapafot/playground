import { lazy } from 'react';

import { resourceRoutes } from '../resource-routes';
import { trafficMirrorSessionPaths } from '../vpc-paths';
import { MODIFY_SEGMENT, MODIFY_TITLE } from './session-form';

const TrafficMirrorSessionListPage = lazy(async () => ({
  default: (await import('./TrafficMirrorSessionListPage')).TrafficMirrorSessionListPage,
}));
const TrafficMirrorSessionDetailPage = lazy(async () => ({
  default: (await import('./TrafficMirrorSessionDetailPage')).TrafficMirrorSessionDetailPage,
}));
const CreateTrafficMirrorSessionPage = lazy(async () => ({
  default: (await import('./CreateTrafficMirrorSessionPage')).CreateTrafficMirrorSessionPage,
}));
const ModifyTrafficMirrorSessionPage = lazy(async () => ({
  default: (await import('./ModifyTrafficMirrorSessionPage')).ModifyTrafficMirrorSessionPage,
}));

export const trafficMirrorSessionsRoutes = resourceRoutes({
  paths: trafficMirrorSessionPaths,
  listTitle: 'Traffic mirror sessions',
  resourceType: 'traffic mirror session',
  list: TrafficMirrorSessionListPage,
  details: TrafficMirrorSessionDetailPage,
  create: CreateTrafficMirrorSessionPage,
  subpages: [
    { segment: MODIFY_SEGMENT, title: MODIFY_TITLE, component: ModifyTrafficMirrorSessionPage },
  ],
});
