import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { eventbridgePaths } from '../eventbridge-paths';
import { AWS_EVENTS_REGISTRY } from './schema-types';

const SchemasPage = lazy(async () => ({
  default: (await import('./SchemasPage')).SchemasPage,
}));
const CreateSchemaPage = lazy(async () => ({
  default: (await import('./CreateSchemaPage')).CreateSchemaPage,
}));
const SchemaPage = lazy(async () => ({
  default: (await import('./SchemaPage')).SchemaPage,
}));
const EditSchemaPage = lazy(async () => ({
  default: (await import('./EditSchemaPage')).EditSchemaPage,
}));

const SCHEMAS_BREADCRUMB: Breadcrumb = { text: 'Schemas', href: eventbridgePaths.schemas() };

function schemaBreadcrumbs({ registry = '', schema = '' }: RouteParams): Breadcrumb[] {
  const registryHref =
    registry === AWS_EVENTS_REGISTRY
      ? eventbridgePaths.schemas()
      : eventbridgePaths.schemas(registry);
  return [
    SCHEMAS_BREADCRUMB,
    { text: registry, href: registryHref },
    { text: schema, href: eventbridgePaths.schema(registry, schema) },
  ];
}

// The fixed path comes before the :registry pattern that would also match it
export const schemaRoutes: ServiceRoute[] = [
  {
    path: eventbridgePaths.schemas(),
    component: SchemasPage,
    pageTitle: () => 'Schemas',
    breadcrumbs: () => [SCHEMAS_BREADCRUMB],
  },
  {
    path: eventbridgePaths.createSchemaPattern,
    component: CreateSchemaPage,
    pageTitle: () => 'Create schema',
    breadcrumbs: () => [
      SCHEMAS_BREADCRUMB,
      { text: 'Create schema', href: eventbridgePaths.createSchema() },
    ],
    closesNavigation: true,
  },
  {
    path: eventbridgePaths.schemaPattern,
    component: SchemaPage,
    pageTitle: () => 'Schema details',
    breadcrumbs: schemaBreadcrumbs,
  },
  {
    path: eventbridgePaths.editSchemaPattern,
    component: EditSchemaPage,
    pageTitle: () => 'Edit schema',
    breadcrumbs: (params) => [
      ...schemaBreadcrumbs(params),
      {
        text: 'Edit',
        href: eventbridgePaths.editSchema(params.registry ?? '', params.schema ?? ''),
      },
    ],
    closesNavigation: true,
  },
];
