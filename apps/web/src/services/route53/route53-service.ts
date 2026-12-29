import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition } from '../types';
import { ZoneBreadcrumbs } from './components/ZoneBreadcrumbs';
import { ROUTE53_BASE_PATH, route53Paths } from './route53-paths';

const HostedZonesPage = lazy(async () => ({
  default: (await import('./hosted-zones/HostedZonesPage')).HostedZonesPage,
}));
const CreateHostedZonePage = lazy(async () => ({
  default: (await import('./hosted-zones/CreateHostedZonePage')).CreateHostedZonePage,
}));
const EditHostedZonePage = lazy(async () => ({
  default: (await import('./hosted-zones/EditHostedZonePage')).EditHostedZonePage,
}));
const ZonePage = lazy(async () => ({
  default: (await import('./zone/ZonePage')).ZonePage,
}));
const CreateRecordPage = lazy(async () => ({
  default: (await import('./records/CreateRecordPage')).CreateRecordPage,
}));
const ImportZoneFilePage = lazy(async () => ({
  default: (await import('./zone-file/ImportZoneFilePage')).ImportZoneFilePage,
}));
const TestRecordPage = lazy(async () => ({
  default: (await import('./test-record/TestRecordPage')).TestRecordPage,
}));

const ZONES_TITLE = 'Hosted zones';
const CREATE_ZONE_TITLE = 'Create hosted zone';
const CREATE_RECORD_TITLE = 'Create record';
const IMPORT_TITLE = 'Import zone file';
const TEST_RECORD_TITLE = 'Test record';

const ZONES_BREADCRUMB: Breadcrumb = { text: ZONES_TITLE, href: route53Paths.hostedZones };
const ZONE_PATTERN = `${route53Paths.hostedZones}/:zoneId`;

function zoneIdOf(params: RouteParams): string {
  return params.zoneId ?? '';
}

function zoneBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const zoneId = zoneIdOf(params);
  return [ZONES_BREADCRUMB, { text: zoneId, href: route53Paths.hostedZone(zoneId) }];
}

export const route53Service: ServiceDefinition = {
  id: 'route53',
  name: 'Route 53',
  fullName: 'Route 53',
  documentTitleName: 'Route 53',
  description: 'Host DNS zones, route traffic with records and check the health of endpoints',
  category: 'Networking & Content Delivery',
  icon: SERVICE_ICONS.route53,
  basePath: ROUTE53_BASE_PATH,
  homePath: route53Paths.hostedZones,
  navItems: [{ type: 'link', text: ZONES_TITLE, href: route53Paths.hostedZones }],
  routes: [
    {
      path: route53Paths.hostedZones,
      component: HostedZonesPage,
      pageTitle: () => ZONES_TITLE,
      breadcrumbs: () => [ZONES_BREADCRUMB],
    },
    {
      path: route53Paths.createHostedZone,
      component: CreateHostedZonePage,
      pageTitle: () => CREATE_ZONE_TITLE,
      breadcrumbs: () => [
        ZONES_BREADCRUMB,
        { text: CREATE_ZONE_TITLE, href: route53Paths.createHostedZone },
      ],
      closesNavigation: true,
    },
    {
      path: ZONE_PATTERN,
      component: ZonePage,
      pageTitle: (params) => `${zoneIdOf(params)} - details`,
      breadcrumbs: zoneBreadcrumbs,
      breadcrumbGroup: ZoneBreadcrumbs,
    },
    {
      path: `${ZONE_PATTERN}/edit`,
      component: EditHostedZonePage,
      pageTitle: (params) => `${zoneIdOf(params)} - edit`,
      breadcrumbs: (params) => [
        ...zoneBreadcrumbs(params),
        { text: 'Edit', href: route53Paths.editHostedZone(zoneIdOf(params)) },
      ],
      breadcrumbGroup: ZoneBreadcrumbs,
      closesNavigation: true,
    },
    {
      path: `${ZONE_PATTERN}/create-record`,
      component: CreateRecordPage,
      pageTitle: () => CREATE_RECORD_TITLE,
      breadcrumbs: (params) => [
        ...zoneBreadcrumbs(params),
        { text: CREATE_RECORD_TITLE, href: route53Paths.createRecord(zoneIdOf(params)) },
      ],
      breadcrumbGroup: ZoneBreadcrumbs,
      closesNavigation: true,
    },
    {
      path: `${ZONE_PATTERN}/import`,
      component: ImportZoneFilePage,
      pageTitle: () => IMPORT_TITLE,
      breadcrumbs: (params) => [
        ...zoneBreadcrumbs(params),
        { text: IMPORT_TITLE, href: route53Paths.importZoneFile(zoneIdOf(params)) },
      ],
      breadcrumbGroup: ZoneBreadcrumbs,
      closesNavigation: true,
    },
    {
      path: `${ZONE_PATTERN}/test-record`,
      component: TestRecordPage,
      pageTitle: () => TEST_RECORD_TITLE,
      breadcrumbs: (params) => [
        ...zoneBreadcrumbs(params),
        { text: TEST_RECORD_TITLE, href: route53Paths.testRecord(zoneIdOf(params)) },
      ],
      breadcrumbGroup: ZoneBreadcrumbs,
      closesNavigation: true,
    },
  ],
};
