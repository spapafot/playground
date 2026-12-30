import { Hono } from 'hono';
import { createKmsService } from '../kms/kms-service.js';
import { createCidrCollectionsService } from './cidr-collections/cidr-collections-service.js';
import { createCidrCollectionRoutes } from './cidr-collections/routes.js';
import { createDnssecService } from './dnssec/dnssec-service.js';
import { createDnssecRoutes } from './dnssec/routes.js';
import { createFeaturesService } from './features/features-service.js';
import { createProtectionsService } from './features/protections-service.js';
import { createFeatureRoutes } from './features/routes.js';
import { createHealthCheckSourcesService } from './health-checks/health-check-sources-service.js';
import { createHealthChecksService } from './health-checks/health-checks-service.js';
import { createHealthStatusService } from './health-checks/health-status-service.js';
import { createHealthCheckRoutes } from './health-checks/routes.js';
import { createHostedZoneRoutes } from './hosted-zones/routes.js';
import type { HostedZonesService } from './hosted-zones/hosted-zones-service.js';
import { createLocationRoutes } from './locations/locations.js';
import { createAliasTargetsService } from './records/alias-targets-service.js';
import { createRecordsService } from './records/records-service.js';
import { createRecordRoutes } from './records/routes.js';
import type { Route53Context } from './route53-context.js';
import { createTagRoutes } from './tags/routes.js';
import type { TagsService } from './tags/tags-service.js';

interface SharedServices {
  hostedZones: HostedZonesService;
  tags: TagsService;
}

export function createRoute53Routes(
  context: Route53Context,
  { hostedZones, tags }: SharedServices,
): Hono {
  return new Hono()
    .route('/', createHostedZoneRoutes(hostedZones))
    .route(
      '/',
      createRecordRoutes(createRecordsService(context.route53), createAliasTargetsService(context)),
    )
    .route(
      '/',
      createFeatureRoutes(
        createFeaturesService(context.route53),
        createProtectionsService(context.route53),
      ),
    )
    .route(
      '/',
      createDnssecRoutes(
        createDnssecService(context.route53, createKmsService({ getClient: context.kms })),
      ),
    )
    .route(
      '/',
      createHealthCheckRoutes(
        createHealthChecksService(context.route53, tags),
        createHealthStatusService(context.route53, context.cloudWatch),
        createHealthCheckSourcesService(context.route53, tags),
      ),
    )
    .route('/', createCidrCollectionRoutes(createCidrCollectionsService(context.route53)))
    .route('/', createLocationRoutes(context.ec2))
    .route('/', createTagRoutes(tags));
}
