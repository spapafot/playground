import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import type { MetricTimeRangeId } from '../../../components/metric-time-range';
import { MetricsWorkspace } from './MetricsWorkspace';
import type { GraphedMetric } from './metrics-types';

const DEFAULT_RANGE: MetricTimeRangeId = '3h';

/** Metrics > Classic metrics: browse namespaces and graph the selected metrics. */
export function MetricsPage() {
  const [graphedMetrics, setGraphedMetrics] = useState<GraphedMetric[]>([]);
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_RANGE);

  return (
    <SpaceBetween size="m">
      <Header variant="h1" info={<InfoLink topic="Metrics" />}>
        Metrics
      </Header>
      <MetricsWorkspace
        graphedMetrics={graphedMetrics}
        onGraphedMetricsChange={setGraphedMetrics}
        selectionType="multi"
        range={range}
        onRangeChange={setRange}
        graphAriaLabel="Metrics graph"
      />
    </SpaceBetween>
  );
}
