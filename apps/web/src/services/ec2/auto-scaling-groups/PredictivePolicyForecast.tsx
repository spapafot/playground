import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { MetricChart, type MetricPoint } from '../../../components/MetricChart';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { usePolicyForecast } from './auto-scaling-groups-queries';
import type { PolicyForecast } from './auto-scaling-groups-types';

interface ForecastGraphProps {
  title: string;
  unit: string;
  points: MetricPoint[];
  forecast: PolicyForecast;
}

function ForecastGraph({ title, unit, points, forecast }: ForecastGraphProps) {
  return (
    <div>
      <Box variant="h4">{title}</Box>
      <MetricChart
        series={[{ id: title, label: title, points }]}
        startTime={new Date(forecast.startTime)}
        endTime={new Date(forecast.endTime)}
        status="finished"
        ariaLabel={title}
        unit={unit}
        hideLegend
      />
    </div>
  );
}

function ForecastGraphs({ groupName, policyName, loadUnit }: PredictivePolicyForecastProps) {
  const { data: forecast, error, refetch } = usePolicyForecast(groupName, policyName, true);
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="the forecast"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!forecast) return <LoadingState text="Loading forecast" />;
  if (forecast.load.length === 0) {
    return (
      <EmptyState
        title="No forecast yet"
        description="A forecast needs 24 hours of metric data. The emulator loses its metrics when it restarts."
      />
    );
  }
  return (
    <ColumnLayout columns={2}>
      <ForecastGraph
        title="Load forecast"
        unit={loadUnit}
        points={forecast.load}
        forecast={forecast}
      />
      <ForecastGraph
        title="Capacity forecast"
        unit="Instances"
        points={forecast.capacity}
        forecast={forecast}
      />
    </ColumnLayout>
  );
}

interface PredictivePolicyForecastProps {
  groupName: string;
  policyName: string;
  /** What the load graph counts, for example "CPU utilization". */
  loadUnit: string;
}

/** The forecast of a policy, which loads when the section is opened. */
export function PredictivePolicyForecast(props: PredictivePolicyForecastProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  return (
    <ExpandableSection
      headerText="Forecast for the next 48 hours"
      headingTagOverride="h4"
      expanded={isExpanded}
      onChange={({ detail }) => setIsExpanded(detail.expanded)}
    >
      {isExpanded && <ForecastGraphs {...props} />}
    </ExpandableSection>
  );
}
