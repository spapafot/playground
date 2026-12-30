import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition } from '../types';
import { ZoneBreadcrumbs } from './components/ZoneBreadcrumbs';
import { CidrCollectionBreadcrumbs } from './cidr/CidrCollectionBreadcrumbs';
import { HealthCheckBreadcrumbs } from './health-checks/HealthCheckBreadcrumbs';
import { ROUTE53_BASE_PATH, route53Paths } from './route53-paths';

const Route53DashboardPage = lazy(async () => ({
  default: (await import('./dashboard/Route53DashboardPage')).Route53DashboardPage,
}));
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

const HealthChecksPage = lazy(async () => ({
  default: (await import('./health-checks/HealthChecksPage')).HealthChecksPage,
}));
const CreateHealthCheckPage = lazy(async () => ({
  default: (await import('./health-checks/CreateHealthCheckPage')).CreateHealthCheckPage,
}));
const EditHealthCheckPage = lazy(async () => ({
  default: (await import('./health-checks/EditHealthCheckPage')).EditHealthCheckPage,
}));
const HealthCheckPage = lazy(async () => ({
  default: (await import('./health-checks/HealthCheckPage')).HealthCheckPage,
}));

const CidrCollectionsPage = lazy(async () => ({
  default: (await import('./cidr/CidrCollectionsPage')).CidrCollectionsPage,
}));
const CreateCidrCollectionPage = lazy(async () => ({
  default: (await import('./cidr/CreateCidrCollectionPage')).CreateCidrCollectionPage,
}));
const CidrCollectionPage = lazy(async () => ({
  default: (await import('./cidr/CidrCollectionPage')).CidrCollectionPage,
}));

const ZONES_TITLE = 'Hosted zones';
const CREATE_ZONE_TITLE = 'Create hosted zone';
const CREATE_RECORD_TITLE = 'Create record';
const IMPORT_TITLE = 'Import zone file';
const TEST_RECORD_TITLE = 'Test record';
const HEALTH_CHECKS_TITLE = 'Health checks';
const CIDR_COLLECTIONS_TITLE = 'CIDR collections';
const CREATE_CIDR_COLLECTION_TITLE = 'Create CIDR collection';
const CREATE_HEALTH_CHECK_TITLE = 'Create health check';

const ZONES_BREADCRUMB: Breadcrumb = { text: ZONES_TITLE, href: route53Paths.hostedZones };
const HEALTH_CHECKS_BREADCRUMB: Breadcrumb = {
  text: HEALTH_CHECKS_TITLE,
  href: route53Paths.healthChecks,
};
const CIDR_COLLECTIONS_BREADCRUMB: Breadcrumb = {
  text: CIDR_COLLECTIONS_TITLE,
  href: route53Paths.cidrCollections,
};
const ZONE_PATTERN = `${route53Paths.hostedZones}/:zoneId`;
const HEALTH_CHECK_PATTERN = `${route53Paths.healthChecks}/:healthCheckId`;

function zoneIdOf(params: RouteParams): string {
  return params.zoneId ?? '';
}

function zoneBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const zoneId = zoneIdOf(params);
  return [ZONES_BREADCRUMB, { text: zoneId, href: route53Paths.hostedZone(zoneId) }];
}

function healthCheckIdOf(params: RouteParams): string {
  return params.healthCheckId ?? '';
}

function healthCheckBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const id = healthCheckIdOf(params);
  return [HEALTH_CHECKS_BREADCRUMB, { text: id, href: route53Paths.healthCheck(id) }];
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
  navItems: [
    { type: 'link', text: 'Dashboard', href: route53Paths.dashboard },
    { type: 'link', text: ZONES_TITLE, href: route53Paths.hostedZones },
    { type: 'link', text: HEALTH_CHECKS_TITLE, href: route53Paths.healthChecks },
    {
      type: 'section',
      text: 'IP-based routing',
      items: [{ type: 'link', text: CIDR_COLLECTIONS_TITLE, href: route53Paths.cidrCollections }],
    },
  ],
  routes: [
    {
      path: route53Paths.dashboard,
      component: Route53DashboardPage,
      pageTitle: () => 'Route 53 dashboard',
      breadcrumbs: () => [{ text: 'Dashboard', href: route53Paths.dashboard }],
    },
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
    {
      path: route53Paths.healthChecks,
      component: HealthChecksPage,
      pageTitle: () => HEALTH_CHECKS_TITLE,
      breadcrumbs: () => [HEALTH_CHECKS_BREADCRUMB],
    },
    {
      path: route53Paths.createHealthCheck,
      component: CreateHealthCheckPage,
      pageTitle: () => CREATE_HEALTH_CHECK_TITLE,
      breadcrumbs: () => [
        HEALTH_CHECKS_BREADCRUMB,
        { text: CREATE_HEALTH_CHECK_TITLE, href: route53Paths.createHealthCheck },
      ],
      closesNavigation: true,
    },
    {
      path: HEALTH_CHECK_PATTERN,
      component: HealthCheckPage,
      pageTitle: (params) => `${healthCheckIdOf(params)} - details`,
      breadcrumbs: healthCheckBreadcrumbs,
      breadcrumbGroup: HealthCheckBreadcrumbs,
    },
    {
      path: `${HEALTH_CHECK_PATTERN}/edit`,
      component: EditHealthCheckPage,
      pageTitle: (params) => `${healthCheckIdOf(params)} - edit`,
      breadcrumbs: (params) => [
        ...healthCheckBreadcrumbs(params),
        { text: 'Edit', href: route53Paths.editHealthCheck(healthCheckIdOf(params)) },
      ],
      breadcrumbGroup: HealthCheckBreadcrumbs,
      closesNavigation: true,
    },
    {
      path: route53Paths.cidrCollections,
      component: CidrCollectionsPage,
      pageTitle: () => CIDR_COLLECTIONS_TITLE,
      breadcrumbs: () => [CIDR_COLLECTIONS_BREADCRUMB],
    },
    {
      path: route53Paths.createCidrCollection,
      component: CreateCidrCollectionPage,
      pageTitle: () => CREATE_CIDR_COLLECTION_TITLE,
      breadcrumbs: () => [
        CIDR_COLLECTIONS_BREADCRUMB,
        { text: CREATE_CIDR_COLLECTION_TITLE, href: route53Paths.createCidrCollection },
      ],
      closesNavigation: true,
    },
    {
      path: `${route53Paths.cidrCollections}/:collectionId`,
      component: CidrCollectionPage,
      pageTitle: ({ collectionId = '' }) => `${collectionId} - details`,
      breadcrumbs: ({ collectionId = '' }) => [
        CIDR_COLLECTIONS_BREADCRUMB,
        { text: collectionId, href: route53Paths.cidrCollection(collectionId) },
      ],
      breadcrumbGroup: CidrCollectionBreadcrumbs,
    },
  ],
};
