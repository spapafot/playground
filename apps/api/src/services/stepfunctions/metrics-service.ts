import {
  getResourceMetrics,
  type MetricDefinition,
  type MetricSeries,
  type MetricWindow,
} from '../shared/metric-data.js';
import { stateMachineArn, type StepFunctionsContext } from './stepfunctions-common.js';

const STATES_NAMESPACE = 'AWS/States';

function count(id: string, label: string, metricName: string): MetricDefinition {
  return { id, label, metricName, stat: 'Sum' };
}

/** The series of the Monitoring tab. The web part groups them by the start of their IDs. */
const STATE_MACHINE_METRICS: readonly MetricDefinition[] = [
  count('started', 'Started', 'ExecutionsStarted'),
  count('succeeded', 'Succeeded', 'ExecutionsSucceeded'),
  count('failed', 'Failed', 'ExecutionsFailed'),
  count('aborted', 'Aborted', 'ExecutionsAborted'),
  count('timedOut', 'Timed out', 'ExecutionsTimedOut'),
  { id: 'timeMinimum', label: 'Minimum', metricName: 'ExecutionTime', stat: 'Minimum' },
  { id: 'timeAverage', label: 'Average', metricName: 'ExecutionTime', stat: 'Average' },
  { id: 'timeMaximum', label: 'Maximum', metricName: 'ExecutionTime', stat: 'Maximum' },
  count('billedDuration', 'Billed duration', 'ExpressExecutionBilledDuration'),
  count('billedMemory', 'Billed memory', 'ExpressExecutionBilledMemory'),
];

export async function getStateMachineMetrics(
  context: StepFunctionsContext,
  name: string,
  window: MetricWindow,
): Promise<MetricSeries[]> {
  return getResourceMetrics(context.cloudwatch(), {
    namespace: STATES_NAMESPACE,
    dimensions: [{ Name: 'StateMachineArn', Value: await stateMachineArn(context, name) }],
    metrics: STATE_MACHINE_METRICS,
    window,
  });
}
