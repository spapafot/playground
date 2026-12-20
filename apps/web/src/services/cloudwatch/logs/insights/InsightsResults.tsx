import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';

import type { TimeZoneMode } from '../logs-format';
import { toQueryChart } from './insights-chart-model';
import type { QueryResult } from './insights-types';
import { InsightsResultsTable } from './InsightsResultsTable';
import { InsightsVisualization } from './InsightsVisualization';

const LOGS_TAB = 'logs';
const VISUALIZATION_TAB = 'visualization';

interface InsightsResultsProps {
  result: QueryResult;
  /** The query that produced the result, for its stats command. */
  queryText: string;
  timeZone: TimeZoneMode;
}

/** The results of a finished query: "Logs" and, for stats queries, its chart. */
export function InsightsResults({ result, queryText, timeZone }: InsightsResultsProps) {
  const chart = toQueryChart(queryText, result);
  // A stats query opens on its chart; others on their records
  const [activeTabId, setActiveTabId] = useState(chart ? VISUALIZATION_TAB : LOGS_TAB);

  return (
    <Tabs
      activeTabId={activeTabId}
      onChange={({ detail }) => setActiveTabId(detail.activeTabId)}
      ariaLabel="Query result views"
      tabs={[
        {
          id: LOGS_TAB,
          label: 'Logs',
          content: <InsightsResultsTable result={result} timeZone={timeZone} />,
        },
        {
          id: VISUALIZATION_TAB,
          label: 'Visualization',
          content: <InsightsVisualization chart={chart} />,
        },
      ]}
    />
  );
}
