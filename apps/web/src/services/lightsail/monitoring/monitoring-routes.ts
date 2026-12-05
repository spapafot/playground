import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { lightsailPaths } from '../lightsail-paths';
import { crumb } from '../lightsail-route-helpers';

const AlarmNotificationsPage = lazy(async () => ({
  default: (await import('./AlarmNotificationsPage')).AlarmNotificationsPage,
}));

/** Alarm notifications (the instance Metrics tab lives in this folder too). Static segments ("create") before ":name". */
export const monitoringRoutes: ServiceRoute[] = [
  {
    path: lightsailPaths.notifications,
    component: AlarmNotificationsPage,
    pageTitle: () => 'Alarm notifications',
    breadcrumbs: () => [crumb('Alarm notifications', lightsailPaths.notifications)],
  },
];
