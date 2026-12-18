import type { MetricTimeRangeId } from '../../../components/metric-time-range';
import { useFunctionMetrics } from '../lambda-queries';
import { buildMetricWidgets } from './metric-widgets';
import { MetricWidgetsContainer } from './MetricWidgetsContainer';

/** The console's dashboard opens on 3 hours. */
export const DEFAULT_MONITOR_RANGE: MetricTimeRangeId = '3h';

const DESCRIPTION =
  'Lambda sends runtime metrics for your functions to Amazon CloudWatch. The metrics shown are an aggregate view of all function runtime activity.';

interface FunctionMetricsContainerProps {
  functionName: string;
  range: MetricTimeRangeId;
  onRangeChange: (range: MetricTimeRangeId) => void;
  /** The Resource dimension: the function name, "<name>:<version>" or "<name>:<alias>". */
  resource?: string;
  description?: string;
}

/** The metric widgets of the console's Monitor dashboard, read from CloudWatch. */
export function FunctionMetricsContainer({
  functionName,
  range,
  onRangeChange,
  resource,
  description = DESCRIPTION,
}: FunctionMetricsContainerProps) {
  const result = useFunctionMetrics(functionName, range, resource);

  return (
    <MetricWidgetsContainer
      title="CloudWatch metrics"
      description={description}
      range={range}
      onRangeChange={onRangeChange}
      result={result}
      buildWidgets={buildMetricWidgets}
    />
  );
}
