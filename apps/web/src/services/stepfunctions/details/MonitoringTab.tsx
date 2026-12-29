import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import {
  DEFAULT_METRIC_RANGE,
  MetricsContainer,
  type MetricWidget,
} from '../../ec2/components/MetricsContainer';
import { useStateMachineMetrics } from '../stepfunctions-queries';

const EXECUTION_WIDGETS: readonly MetricWidget[] = [
  { id: 'started', title: 'Executions started', unit: 'Count' },
  { id: 'succeeded', title: 'Executions succeeded', unit: 'Count' },
  { id: 'failed', title: 'Executions failed', unit: 'Count' },
  { id: 'aborted', title: 'Executions aborted', unit: 'Count' },
  { id: 'timedOut', title: 'Executions timed out', unit: 'Count' },
  { id: 'time', title: 'Execution time', unit: 'Milliseconds' },
];
const COST_WIDGETS: readonly MetricWidget[] = [
  { id: 'billedDuration', title: 'Billed duration', unit: 'Milliseconds' },
  { id: 'billedMemory', title: 'Billed memory', unit: 'Bytes' },
];

interface MonitoringTabProps {
  stateMachineName: string;
  /** Step Functions bills only Express executions by duration and memory. */
  isExpress: boolean;
}

/** The capture shows only the two titles, so the graphs are those of the AWS guide. */
export function MonitoringTab({ stateMachineName, isExpress }: MonitoringTabProps) {
  const [range, setRange] = useState(DEFAULT_METRIC_RANGE);
  const metrics = useStateMachineMetrics(stateMachineName, range);
  const executionMetrics = (
    <MetricsContainer
      title="Execution metrics"
      widgets={EXECUTION_WIDGETS}
      range={range}
      onRangeChange={setRange}
      query={metrics}
    />
  );
  if (!isExpress) return executionMetrics;
  return (
    <SpaceBetween size="l">
      {executionMetrics}
      <MetricsContainer
        title="Cost-related metrics"
        widgets={COST_WIDGETS}
        range={range}
        onRangeChange={setRange}
        query={metrics}
      />
    </SpaceBetween>
  );
}
