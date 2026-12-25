import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { poolSectionRoute } from '../cognito-route-helpers';

const ReplicationPage = lazy(async () => ({
  default: (await import('./ReplicationPage')).ReplicationPage,
}));

export const replicasRoutes: ServiceRoute[] = [
  poolSectionRoute('multiRegionReplication', 'Multi-Region replication', ReplicationPage),
];
