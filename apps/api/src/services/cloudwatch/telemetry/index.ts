import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import { IAMClient } from '@aws-sdk/client-iam';
import { ObservabilityAdminClient } from '@aws-sdk/client-observabilityadmin';
import type { ClientFactory } from '../../../emulator/client-factory.js';
import { createTelemetryRoutes } from './routes.js';
import { createS3TableIntegrationSourceRoutes } from './s3-table-integration-sources-routes.js';
import { createS3TableIntegrationSourcesService } from './s3-table-integration-sources-service.js';
import { createS3TableIntegrationRoutes } from './s3-table-integrations-routes.js';
import { createS3TableIntegrationsService } from './s3-table-integrations-service.js';
import { createTelemetryConfigService } from './telemetry-config-service.js';
import { createTelemetryPipelinesService } from './telemetry-pipelines-service.js';
import { createTelemetryRulesService } from './telemetry-rules-service.js';
import { createTelemetrySetupService } from './telemetry-setup-service.js';

/**
 * The Ingestion and Setup routes on the CloudWatch observability admin API, with its own client;
 * OTel enrichment uses the module's CloudWatch client. The IAM client makes the new role an S3
 * table integration is created with; the CloudWatch Logs client associates its data sources.
 */
export function createTelemetryArea(clients: ClientFactory, cloudwatch: () => CloudWatchClient) {
  const observabilityAdmin = clients.provider(
    'cloudwatch-observabilityadmin',
    (baseConfig) => new ObservabilityAdminClient(baseConfig),
  );
  const iam = clients.provider(
    'cloudwatch-telemetry-iam',
    (baseConfig) => new IAMClient(baseConfig),
  );
  const logs = clients.provider(
    'cloudwatch-telemetry-logs',
    (baseConfig) => new CloudWatchLogsClient(baseConfig),
  );
  return createTelemetryRoutes({
    config: createTelemetryConfigService(observabilityAdmin),
    rules: createTelemetryRulesService(observabilityAdmin),
    pipelines: createTelemetryPipelinesService(observabilityAdmin),
    setup: createTelemetrySetupService(observabilityAdmin, cloudwatch),
  })
    .route(
      '/',
      createS3TableIntegrationRoutes(createS3TableIntegrationsService(observabilityAdmin, iam)),
    )
    .route('/', createS3TableIntegrationSourceRoutes(createS3TableIntegrationSourcesService(logs)));
}
