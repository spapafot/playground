import {
  getResourceMetrics,
  type MetricSeries,
  type MetricWindow,
} from '../../shared/metric-data.js';
import type { ApigatewayContext } from '../apigateway-context.js';

const API_GATEWAY_NAMESPACE = 'AWS/ApiGateway';

/**
 * The console's HTTP API stage graphs, labelled with the metric names. The emulator does not
 * publish IntegrationLatency, so that graph is left out.
 */
const STAGE_METRICS = [
  { id: 'count', label: 'Count', metricName: 'Count', stat: 'Sum' },
  { id: 'errors4xx', label: '4xx', metricName: '4xx', stat: 'Sum' },
  { id: 'errors5xx', label: '5xx', metricName: '5xx', stat: 'Sum' },
  { id: 'latency', label: 'Latency', metricName: 'Latency', stat: 'Average' },
  { id: 'dataProcessed', label: 'DataProcessed', metricName: 'DataProcessed', stat: 'Sum' },
] as const;

/** The AWS/ApiGateway metrics of one stage of an HTTP API. */
export function createHttpMetricsService(context: ApigatewayContext) {
  async function getStageMetrics(
    apiId: string,
    stageName: string,
    window: MetricWindow,
  ): Promise<MetricSeries[]> {
    return getResourceMetrics(context.cloudwatch(), {
      namespace: API_GATEWAY_NAMESPACE,
      dimensions: [
        { Name: 'ApiId', Value: apiId },
        { Name: 'Stage', Value: stageName },
      ],
      metrics: STAGE_METRICS,
      window,
    });
  }

  return { getStageMetrics };
}

export type HttpMetricsService = ReturnType<typeof createHttpMetricsService>;
