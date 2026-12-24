import {
  DeleteAccessLogSettingsCommand,
  GetStageCommand,
  UpdateStageCommand,
} from '@aws-sdk/client-apigatewayv2';
import { assertLoadedState } from '../../shared/loaded-state.js';
import {
  getResourceMetrics,
  type MetricSeries,
  type MetricWindow,
} from '../../shared/metric-data.js';
import type { ApigatewayContext } from '../apigateway-context.js';
import { accessLogSubject, type SaveAccessLogInput } from '../http-logging/http-logging-service.js';
import { toWebSocketStage } from './websocket-mappers.js';

const API_GATEWAY_NAMESPACE = 'AWS/ApiGateway';

/**
 * The WebSocket metrics the emulator publishes per stage. It publishes no ConnectCount: a
 * connection counts as a $connect message.
 */
const STAGE_METRICS = [
  { id: 'messageCount', label: 'MessageCount', metricName: 'MessageCount', stat: 'Sum' },
  {
    id: 'integrationLatency',
    label: 'IntegrationLatency',
    metricName: 'IntegrationLatency',
    stat: 'Average',
  },
  { id: 'clientError', label: 'ClientError', metricName: 'ClientError', stat: 'Sum' },
  { id: 'executionError', label: 'ExecutionError', metricName: 'ExecutionError', stat: 'Sum' },
  {
    id: 'integrationError',
    label: 'IntegrationError',
    metricName: 'IntegrationError',
    stat: 'Sum',
  },
] as const;

/**
 * Access logging and metrics of WebSocket API stages. The emulator stores throttling and
 * execution log settings but applies neither, so Playground leaves them out.
 */
export function createWebSocketStageSettingsService(context: ApigatewayContext) {
  /** null stops the access logs. */
  async function setAccessLog(
    apiId: string,
    stageName: string,
    input: SaveAccessLogInput | null,
  ): Promise<void> {
    if (input === null) {
      await context
        .http()
        .send(new DeleteAccessLogSettingsCommand({ ApiId: apiId, StageName: stageName }));
      return;
    }
    if (input.loaded !== undefined) {
      const stage = await context
        .http()
        .send(new GetStageCommand({ ApiId: apiId, StageName: stageName }));
      const { accessLog } = toWebSocketStage({ ...stage, StageName: stageName }, null);
      assertLoadedState(accessLogSubject(stageName), input.loaded, accessLog);
    }
    await context.http().send(
      new UpdateStageCommand({
        ApiId: apiId,
        StageName: stageName,
        AccessLogSettings: { DestinationArn: input.destinationArn, Format: input.format },
      }),
    );
  }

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

  return { setAccessLog, getStageMetrics };
}

export type WebSocketStageSettingsService = ReturnType<typeof createWebSocketStageSettingsService>;
