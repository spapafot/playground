import type { TabsProps } from '@cloudscape-design/components/tabs';
import { useState, type ReactNode } from 'react';

import { MetricsBrowser } from './MetricsBrowser';
import { BROWSE_ROOT, metricsAtLocation, type BrowseLocation } from './metrics-model';
import { useMetrics } from './metrics-queries';
import type { MetricSummary } from './metrics-types';

export const BROWSE_TAB = 'browse';

interface BrowseTabOptions {
  selectionType: 'multi' | 'single';
  selectedMetrics: readonly MetricSummary[];
  onSelectionChange: (metrics: MetricSummary[]) => void;
  /** Buttons for the current view, such as "Graph with SQL" on the Metrics page. */
  renderActions?: (view: BrowseView) => ReactNode;
}

/** Where the Browse tab is and what it lists. */
export interface BrowseView {
  location: BrowseLocation;
  searchText: string;
  metrics: readonly MetricSummary[];
}

/**
 * The "Browse (n)" tab: namespace cards, dimension sets and the metric table, with its location
 * and search. The count is the number of metrics at the current level.
 */
export function useBrowseTab({
  selectionType,
  selectedMetrics,
  onSelectionChange,
  renderActions,
}: BrowseTabOptions): TabsProps.Tab {
  const metricsQuery = useMetrics();
  const [location, setLocation] = useState<BrowseLocation>(BROWSE_ROOT);
  const [searchText, setSearchText] = useState('');
  const metrics = metricsQuery.data ?? [];
  const browseCount = metricsAtLocation(metrics, location, searchText).length;

  return {
    id: BROWSE_TAB,
    label: `Browse (${browseCount.toLocaleString('en-US')})`,
    content: (
      <MetricsBrowser
        metrics={metrics}
        isLoading={metricsQuery.isPending}
        error={metricsQuery.error}
        onRetry={() => void metricsQuery.refetch()}
        location={location}
        onLocationChange={setLocation}
        searchText={searchText}
        onSearchTextChange={setSearchText}
        selectionType={selectionType}
        selectedMetrics={selectedMetrics}
        onSelectionChange={onSelectionChange}
        actions={renderActions?.({ location, searchText, metrics })}
      />
    ),
  };
}
