import { useState } from 'react';

import type { MetricTimeRangeId } from '../../../components/metric-time-range';
import { useFunctionMetrics } from '../lambda-queries';
import { buildMetricWidgets } from './metric-widgets';
import { MetricWidgetsContainer } from './MetricWidgetsContainer';

/** The console's dashboard opens on 3 hours. */
const DEFAULT_RANGE: MetricTimeRangeId = '3h';

interface FunctionMetricsContainerProps {
  functionName: string;
}

/** The metric widgets of the console's Monitor dashboard, read from CloudWatch. */
export function FunctionMetricsContainer({ functionName }: FunctionMetricsContainerProps) {
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_RANGE);
  const result = useFunctionMetrics(functionName, range);

  return (
    <MetricWidgetsContainer
      title="CloudWatch metrics"
      description="Lambda sends runtime metrics for your functions to Amazon CloudWatch. The metrics shown are an aggregate view of all function runtime activity."
      range={range}
      onRangeChange={setRange}
      result={result}
      buildWidgets={buildMetricWidgets}
    />
  );
}
