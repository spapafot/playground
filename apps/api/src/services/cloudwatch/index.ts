import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import { Hono } from 'hono';
import type { ServiceModule } from '../service-module.js';
import { createAlarmsService } from './alarms/alarms-service.js';
import { createAlarmsRoutes } from './alarms/routes.js';
import { createDashboardsService } from './dashboards/dashboards-service.js';
import { createDashboardsRoutes } from './dashboards/routes.js';
import { createInsightsRoutes } from './logs/insights-routes.js';
import { createInsightsService } from './logs/insights-service.js';
import { createLogsService } from './logs/logs-service.js';
import { createLogsRoutes } from './logs/routes.js';
import { createQueryDefinitionsRoutes } from './logs/query-definitions-routes.js';
import { createQueryDefinitionsService } from './logs/query-definitions-service.js';
import { createMetricsService } from './metrics/metrics-service.js';
import { createMetricsRoutes } from './metrics/routes.js';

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
    const logsService = createLogsService(getLogsClient);
    const routes = new Hono()
      .route('/', createLogsRoutes(logsService))
      .route('/logs', createInsightsRoutes(createInsightsService(getLogsClient)))
      .route('/logs', createQueryDefinitionsRoutes(createQueryDefinitionsService(getLogsClient)))
      .route('/', createMetricsRoutes(createMetricsService(getCloudWatchClient)))
      .route('/', createAlarmsRoutes(createAlarmsService(getCloudWatchClient)))
      .route('/', createDashboardsRoutes(createDashboardsService(getCloudWatchClient)));
    return { routes, countResources: logsService.countLogGroups };
  },
};
