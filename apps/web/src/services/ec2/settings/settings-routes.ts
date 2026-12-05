import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { ec2Paths } from '../ec2-paths';

const Ec2SettingsPage = lazy(async () => ({
  default: (await import('./Ec2SettingsPage')).Ec2SettingsPage,
}));

export const settingsRoutes: ServiceRoute[] = [
  {
    path: ec2Paths.settings,
    component: Ec2SettingsPage,
    pageTitle: () => 'Settings',
    breadcrumbs: () => [{ text: 'Settings', href: ec2Paths.settings }],
  },
];
