import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { ObservabilityAdminClient } from '@aws-sdk/client-observabilityadmin';
import type { ClientFactory } from '../../../emulator/client-factory.js';
import { createTelemetryRoutes } from './routes.js';
import { createTelemetryConfigService } from './telemetry-config-service.js';
import { createTelemetryPipelinesService } from './telemetry-pipelines-service.js';
import { createTelemetryRulesService } from './telemetry-rules-service.js';
import { createTelemetrySetupService } from './telemetry-setup-service.js';

/**
 * The Ingestion and Setup routes on the CloudWatch observability admin API, with its own client;
 * OTel enrichment uses the module's CloudWatch client.
 */
export function createTelemetryArea(clients: ClientFactory, cloudwatch: () => CloudWatchClient) {
  const observabilityAdmin = clients.provider(
    'cloudwatch-observabilityadmin',
    (baseConfig) => new ObservabilityAdminClient(baseConfig),
  );
  return createTelemetryRoutes({
    config: createTelemetryConfigService(observabilityAdmin),
    rules: createTelemetryRulesService(observabilityAdmin),
    pipelines: createTelemetryPipelinesService(observabilityAdmin),
    setup: createTelemetrySetupService(observabilityAdmin, cloudwatch),
  });
}
