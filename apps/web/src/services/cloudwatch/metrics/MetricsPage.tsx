import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { relativeRange, type GraphTimeRange } from '../time-range/graph-time-range';
import { EMPTY_GRAPH, type ClassicGraph } from './classic-graph';
import { ClassicMetricsWorkspace } from './ClassicMetricsWorkspace';

const DEFAULT_RANGE = relativeRange('3h');

/**
 * Metrics > Classic metrics: browse namespaces and graph metrics, math, SEARCH, Metrics Insights
 * and Lambda data source queries.
 */
export function MetricsPage() {
  const [graph, setGraph] = useState<ClassicGraph>(EMPTY_GRAPH);
  const [range, setRange] = useState<GraphTimeRange>(DEFAULT_RANGE);

  return (
    <SpaceBetween size="m">
      <Header variant="h1" info={<InfoLink topic="Metrics" />}>
        Metrics
      </Header>
      <ClassicMetricsWorkspace
        graph={graph}
        onGraphChange={setGraph}
        range={range}
        onRangeChange={setRange}
      />
    </SpaceBetween>
  );
}
