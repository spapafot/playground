import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { useContributorReport } from './log-settings-queries';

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

interface ContributorReportModalProps {
  ruleName: string;
  onDismiss: () => void;
}

/** The rule's top contributors over the last hour. */
export function ContributorReportModal({ ruleName, onDismiss }: ContributorReportModalProps) {
  const { data: report, error, isPending, isFetching, refetch } = useContributorReport(ruleName);
  const keyLabels = report?.keyLabels ?? [];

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
      )}
    </Modal>
  );
}
