import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import { MetricChart, type MetricSeries } from '../../../../../components/MetricChart';
import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { REPORT_WINDOW_MS, useContributorReport } from './log-settings-queries';
import type { ContributorReport } from './log-settings-types';

const CHART_HEIGHT = 200;

interface ContributorRow {
  rank: number;
  keys: string[];
  value: number;
}

function buildColumns(keyLabels: string[]): TableProps.ColumnDefinition<ContributorRow>[] {
  return [
    { id: 'rank', header: 'Rank', cell: (row) => row.rank },
    ...keyLabels.map((label, keyIndex) => ({
      id: `key-${keyIndex}`,
      header: label,
      cell: (row: ContributorRow) => row.keys[keyIndex] ?? '-',
    })),
    { id: 'value', header: 'Value', cell: (row) => row.value },
  ];
}

/** One line per contributor, named by its keys. */
function contributorSeries(report: ContributorReport | undefined): MetricSeries[] {
  return (report?.contributors ?? []).map((contributor, index) => ({
    id: `contributor-${index}`,
    label: contributor.keys.join(', '),
    points: contributor.points,
  }));
}

interface ContributorReportModalProps {
  ruleName: string;
  onDismiss: () => void;
}

/** The rule's top contributors over the last hour, as a graph and a table. */
export function ContributorReportModal({ ruleName, onDismiss }: ContributorReportModalProps) {
  const {
    data: report,
    error,
    isPending,
    isFetching,
    refetch,
    dataUpdatedAt,
  } = useContributorReport(ruleName);
  const keyLabels = report?.keyLabels ?? [];
  const series = contributorSeries(report);
  // The chart's own empty text points at a dashboard time range, which this dialog doesn't have
  const hasNoPoints = !isPending && series.every((item) => item.points.length === 0);
  // The report covers the hour before it was fetched
  const endTime = new Date(dataUpdatedAt || Date.now());
  const startTime = new Date(endTime.getTime() - REPORT_WINDOW_MS);

  return (
    <Modal
      visible
      size="large"
      header={`Top contributors of ${ruleName}`}
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <Button onClick={onDismiss}>Close</Button>
        </Box>
      }
    >
      {error ? (
        <ResourceErrorAlert error={error} resourceLabel="report" onRetry={() => void refetch()} />
      ) : (
        <SpaceBetween size="l">
          {hasNoPoints ? (
            <Box textAlign="center" color="inherit" padding={{ vertical: 'l' }}>
              <b>No data available.</b>
              <Box variant="p" color="inherit">
                The rule found no contributors in the last hour.
              </Box>
            </Box>
          ) : (
            <MetricChart
              series={series}
              startTime={startTime}
              endTime={endTime}
              status={isPending ? 'loading' : 'finished'}
              ariaLabel={`Top contributors of ${ruleName} over time`}
              height={CHART_HEIGHT}
            />
          )}
          <Table
            variant="embedded"
            loading={isPending}
            loadingText="Loading contributors"
            header={
              <Header
                description={
                  report
                    ? `Last hour: ${report.uniqueContributors} unique contributors, total ${report.aggregateValue}.`
                    : 'Last hour'
                }
                actions={
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh"
                    loading={isFetching && !isPending}
                    onClick={() => void refetch()}
                  />
                }
              >
                Contributors
              </Header>
            }
            items={(report?.contributors ?? []).map((contributor, index) => ({
              rank: index + 1,
              keys: contributor.keys,
              value: contributor.value,
            }))}
            columnDefinitions={buildColumns(keyLabels)}
            empty={<Box textAlign="center">No contributors in the last hour.</Box>}
          />
        </SpaceBetween>
      )}
    </Modal>
  );
}
