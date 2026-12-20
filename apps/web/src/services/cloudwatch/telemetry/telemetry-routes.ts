import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { telemetryPaths } from './telemetry-paths';

const IngestionPage = lazy(async () => ({
  default: (await import('./IngestionPage')).IngestionPage,
}));
const CreateTelemetryRulePage = lazy(async () => ({
  default: (await import('./TelemetryRuleFormPage')).CreateTelemetryRulePage,
}));
const EditTelemetryRulePage = lazy(async () => ({
  default: (await import('./TelemetryRuleFormPage')).EditTelemetryRulePage,
}));
const CreatePipelinePage = lazy(async () => ({
  default: (await import('./PipelineFormPage')).CreatePipelinePage,
}));
const EditPipelinePage = lazy(async () => ({
  default: (await import('./PipelineFormPage')).EditPipelinePage,
}));
const CreateS3TableIntegrationPage = lazy(async () => ({
  default: (await import('./S3TableIntegrationFormPage')).CreateS3TableIntegrationPage,
}));
const SetupPage = lazy(async () => ({
  default: (await import('./SetupPage')).SetupPage,
}));

const INGESTION_TITLE = 'Ingestion';
const INGESTION_BREADCRUMB: Breadcrumb = { text: INGESTION_TITLE, href: telemetryPaths.ingestion };
const SETUP_TITLE = 'Setup';

function ruleName(params: RouteParams): string {
  return params.rule ?? '';
}

function pipelineName(params: RouteParams): string {
  return params.pipeline ?? '';
}

// The static "create" segments are registered before the parameters
export const TELEMETRY_ROUTES: ServiceRoute[] = [
  {
    path: telemetryPaths.ingestion,
    component: IngestionPage,
    pageTitle: () => INGESTION_TITLE,
    breadcrumbs: () => [INGESTION_BREADCRUMB],
  },
  {
    path: telemetryPaths.createRule,
    component: CreateTelemetryRulePage,
    pageTitle: () => `Create enablement rule | ${INGESTION_TITLE}`,
    breadcrumbs: () => [
      INGESTION_BREADCRUMB,
      { text: 'Create enablement rule', href: telemetryPaths.createRule },
    ],
    closesNavigation: true,
  },
  {
    path: telemetryPaths.editRulePattern,
    component: EditTelemetryRulePage,
    pageTitle: (params) => `Edit ${ruleName(params)} | ${INGESTION_TITLE}`,
    breadcrumbs: (params) => [
      INGESTION_BREADCRUMB,
      { text: `Edit ${ruleName(params)}`, href: telemetryPaths.editRule(ruleName(params)) },
    ],
    closesNavigation: true,
  },
  {
    path: telemetryPaths.createPipeline,
    component: CreatePipelinePage,
    pageTitle: () => `Create pipeline | ${INGESTION_TITLE}`,
    breadcrumbs: () => [
      INGESTION_BREADCRUMB,
      { text: 'Create pipeline', href: telemetryPaths.createPipeline },
    ],
    closesNavigation: true,
  },
  {
    path: telemetryPaths.editPipelinePattern,
    component: EditPipelinePage,
    pageTitle: (params) => `Edit ${pipelineName(params)} | ${INGESTION_TITLE}`,
    breadcrumbs: (params) => [
      INGESTION_BREADCRUMB,
      {
        text: `Edit ${pipelineName(params)}`,
        href: telemetryPaths.editPipeline(pipelineName(params)),
      },
    ],
    closesNavigation: true,
  },
  {
    path: telemetryPaths.createS3TableIntegration,
    component: CreateS3TableIntegrationPage,
    pageTitle: () => `Create S3 table integration | ${INGESTION_TITLE}`,
    breadcrumbs: () => [
      INGESTION_BREADCRUMB,
      { text: 'Create S3 table integration', href: telemetryPaths.createS3TableIntegration },
    ],
    closesNavigation: true,
  },
  {
    path: telemetryPaths.setup,
    component: SetupPage,
    pageTitle: () => SETUP_TITLE,
    breadcrumbs: () => [{ text: SETUP_TITLE, href: telemetryPaths.setup }],
  },
];
