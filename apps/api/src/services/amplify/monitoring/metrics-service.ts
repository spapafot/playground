import {
  getResourceMetrics,
  type MetricSeries,
  type MetricWindow,
} from '../../shared/metric-data.js';
import type { AmplifyContext } from '../amplify-context.js';
import { AMPLIFY_HOSTING_NAMESPACE, APP_DIMENSION } from './alarms-service.js';

/**
 * The series of the Metrics page, labelled as the console's legends: "Requests (sum)", "Data
 * transfer (sum)" with BytesDownloaded and BytesUploaded, "4xx errors (sum)", "5xx errors (sum)"
 * and "Time to first byte (average)" (Latency).
 */
const APP_METRICS = [
  { id: 'requests', label: 'Requests', metricName: 'Requests', stat: 'Sum' },
  { id: 'bytesDownloaded', label: 'BytesDownloaded', metricName: 'BytesDownloaded', stat: 'Sum' },
  { id: 'bytesUploaded', label: 'BytesUploaded', metricName: 'BytesUploaded', stat: 'Sum' },
  { id: 'errors4xx', label: '4xxErrors', metricName: '4xxErrors', stat: 'Sum' },
  { id: 'errors5xx', label: '5xxErrors', metricName: '5xxErrors', stat: 'Sum' },
  { id: 'latency', label: 'Latency', metricName: 'Latency', stat: 'Average' },
] as const;

/** The app's AWS/AmplifyHosting metrics; the emulator publishes none yet, so they are empty. */
export async function getAppMetrics(
  context: AmplifyContext,
  appId: string,
  window: MetricWindow,
): Promise<MetricSeries[]> {
  return getResourceMetrics(context.cloudwatch(), {
    namespace: AMPLIFY_HOSTING_NAMESPACE,
    dimensions: [{ Name: APP_DIMENSION, Value: appId }],
    metrics: APP_METRICS,
    window,
  });
}
