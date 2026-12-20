import { ListAggregateLogGroupSummariesGroupBy } from '@aws-sdk/client-cloudwatch-logs';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { listServiceRoles } from '../../shared/service-role.js';
import { createAnomalyDetectorsService } from './anomaly-detectors-service.js';
import { createAnomalyRoutes } from './anomaly-routes.js';
import { createContributorInsightsRoutes } from './contributor-insights-routes.js';
import { createContributorInsightsService } from './contributor-insights-service.js';
import { createDataProtectionService } from './data-protection-service.js';
import { createFieldIndexesService } from './field-indexes-service.js';
import { createIngestionRoutes } from './ingestion-routes.js';
import { createIngestionService } from './ingestion-service.js';
import type { LogSettingsClients } from './log-settings-clients.js';
import { createMetricFilterRoutes } from './metric-filter-routes.js';
import { createMetricFiltersService } from './metric-filters-service.js';
import { createPolicyRoutes } from './policy-routes.js';
import { createSettingsSummaryService } from './settings-summary-service.js';
import { createSubscriptionFilterRoutes } from './subscription-filter-routes.js';
import { createSubscriptionFiltersService } from './subscription-filters-service.js';
import { createTransformerService } from './transformer-service.js';

const dataSourcesQuery = z.object({
  groupBy: z
    .enum([
      ListAggregateLogGroupSummariesGroupBy.DATA_SOURCE_NAME_AND_TYPE,
      ListAggregateLogGroupSummariesGroupBy.DATA_SOURCE_NAME_TYPE_AND_FORMAT,
    ])
    .default(ListAggregateLogGroupSummariesGroupBy.DATA_SOURCE_NAME_TYPE_AND_FORMAT),
});

/**
 * The settings of a log group beyond retention, protection and tags: metric and subscription
 * filters, data protection, field indexes, transformer, anomaly detection, Contributor
 * Insights, bearer token authentication and syslog ingestion, plus the summaries the log groups
 * list shows for them.
 */
export function createLogSettingsRoutes(clients: LogSettingsClients) {
  const contributorInsights = createContributorInsightsService(clients);
  const summaries = createSettingsSummaryService(clients, contributorInsights);
  return new Hono()
    .route('/', createMetricFilterRoutes(createMetricFiltersService(clients)))
    .route('/', createSubscriptionFilterRoutes(createSubscriptionFiltersService(clients)))
    .route(
      '/',
      createPolicyRoutes({
        dataProtection: createDataProtectionService(clients),
        fieldIndexes: createFieldIndexesService(clients),
        transformer: createTransformerService(clients),
      }),
    )
    .route('/', createAnomalyRoutes(createAnomalyDetectorsService(clients)))
    .route('/', createContributorInsightsRoutes(contributorInsights))
    .route('/', createIngestionRoutes(createIngestionService(clients)))
    .get('/log-group-settings', async (context) =>
      context.json({ logGroupSettings: await summaries.listAllSummaries() }),
    )
    .get('/log-groups/:name/settings', async (context) =>
      context.json({ settings: await summaries.getDetail(context.req.param('name')) }),
    )
    .get('/log-data-sources', validate('query', dataSourcesQuery), async (context) =>
      context.json({
        dataSources: await summaries.listDataSources(context.req.valid('query').groupBy),
      }),
    )
    .get('/service-roles', async (context) =>
      context.json({ roles: await listServiceRoles(clients.iam()) }),
    );
}
