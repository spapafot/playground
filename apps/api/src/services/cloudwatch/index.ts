import { AutoScalingClient } from '@aws-sdk/client-auto-scaling';
import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import { IAMClient } from '@aws-sdk/client-iam';
import { LambdaClient } from '@aws-sdk/client-lambda';
import { Hono } from 'hono';
import type { ServiceModule } from '../service-module.js';
import { createAlarmActionAccess } from './alarms/alarm-action-access.js';
import { createAlarmsService } from './alarms/alarms-service.js';
import { createLogAlarmRoles } from './alarms/log-alarm-roles.js';
import { createMuteRulesRoutes } from './alarms/mute-rules/routes.js';
import { createMuteRulesService } from './alarms/mute-rules/mute-rules-service.js';
import { createAlarmsRoutes } from './alarms/routes.js';
import { createScalingPoliciesRoutes } from './alarms/scaling-policies-routes.js';
import { createScalingPoliciesService } from './alarms/scaling-policies-service.js';
import { createCustomWidgetsService } from './custom-widgets/custom-widgets-service.js';
import { createCustomWidgetsRoutes } from './custom-widgets/routes.js';
import { createDashboardsService } from './dashboards/dashboards-service.js';
import { createDashboardsRoutes } from './dashboards/routes.js';
import { createLogSettingsArea } from './log-settings/index.js';
import { createInsightsRoutes } from './logs/insights-routes.js';
import { createInsightsService } from './logs/insights-service.js';
import { createLogsService } from './logs/logs-service.js';
import { createLogsRoutes } from './logs/routes.js';
import { createQueryDefinitionsRoutes } from './logs/query-definitions-routes.js';
import { createQueryDefinitionsService } from './logs/query-definitions-service.js';
import { createMetricQueriesService } from './metric-queries/metric-queries-service.js';
import { createMetricQueriesRoutes } from './metric-queries/routes.js';
import { createMetricStreamsService } from './metric-streams/metric-streams-service.js';
import { createMetricStreamsRoutes } from './metric-streams/routes.js';
import { createMetricsService } from './metrics/metrics-service.js';
import { createMetricsRoutes } from './metrics/routes.js';
import { createTelemetryArea } from './telemetry/index.js';

// One module for all of CloudWatch: Logs, metrics, alarms and dashboards. Logs and the rest use
// different SDK clients, so each has its own client provider; the routes share /api/cloudwatch
export const cloudwatchModule: ServiceModule = {
  id: 'cloudwatch',
  name: 'CloudWatch',
  resourceLabel: 'Log groups',
  create: ({ clients }) => {
    const getLogsClient = clients.provider(
      'cloudwatch-logs',
      (baseConfig) => new CloudWatchLogsClient(baseConfig),
    );
    const getCloudWatchClient = clients.provider(
      'cloudwatch',
      (baseConfig) => new CloudWatchClient(baseConfig),
    );
    // Lambda permissions for alarm actions and custom dashboard widgets; Auto Scaling policies
    // to pick from
    const getLambdaClient = clients.provider(
      'cloudwatch-lambda',
      (baseConfig) => new LambdaClient(baseConfig),
    );
    const getAutoScalingClient = clients.provider(
      'cloudwatch-auto-scaling',
      (baseConfig) => new AutoScalingClient(baseConfig),
    );
    // The role a new metric stream writes to Firehose with, and a log alarm's query role
    const getIamClient = clients.provider(
      'cloudwatch-iam',
      (baseConfig) => new IAMClient(baseConfig),
    );
    const alarmsService = createAlarmsService(
      getCloudWatchClient,
      createAlarmActionAccess(getLambdaClient),
      createLogAlarmRoles(getIamClient),
    );
    const logsService = createLogsService(getLogsClient);
    const routes = new Hono()
      .route('/', createLogsRoutes(logsService))
      .route('/', createLogSettingsArea(clients, getLogsClient, getCloudWatchClient))
      .route('/logs', createInsightsRoutes(createInsightsService(getLogsClient)))
      .route('/logs', createQueryDefinitionsRoutes(createQueryDefinitionsService(getLogsClient)))
      .route('/', createMetricsRoutes(createMetricsService(getCloudWatchClient)))
      .route('/', createMetricQueriesRoutes(createMetricQueriesService(getCloudWatchClient)))
      .route(
        '/',
        createMetricStreamsRoutes(createMetricStreamsService(getCloudWatchClient, getIamClient)),
      )
      .route('/', createAlarmsRoutes(alarmsService))
      .route('/', createMuteRulesRoutes(createMuteRulesService(getCloudWatchClient)))
      .route('/', createScalingPoliciesRoutes(createScalingPoliciesService(getAutoScalingClient)))
      .route('/', createDashboardsRoutes(createDashboardsService(getCloudWatchClient)))
      .route('/', createCustomWidgetsRoutes(createCustomWidgetsService(getLambdaClient)))
      .route('/', createTelemetryArea(clients, getCloudWatchClient));
    return { routes, countResources: logsService.countLogGroups };
  },
};
