import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../../api/client';
import { EmptyState } from '../../../../components/EmptyState';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE } from '../../../../components/TablePreferences';
import { useReportError } from '../../../../shell/notifications';
import { formatDateTime } from '../../../../utils/format';
import { databasesApi } from '../databases-api';
import { formatBytes, logDownloadName } from '../databases-format';
import { databasesKeys, useLogFileContent, useLogFiles } from '../databases-queries';
import type { LogFile } from '../databases-types';
import './logs-table.css';

/** Saves a text as a file through a temporary link, as the browser's download would. */
function saveTextFile(fileName: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

function useDownloadLog(instanceId: string): (fileName: string) => Promise<void> {
  const queryClient = useQueryClient();
  const reportError = useReportError();
  return async (fileName: string) => {
    try {
      const content = await queryClient.fetchQuery({
        queryKey: databasesKeys.logFile(instanceId, fileName),
        queryFn: () => databasesApi.readLogFile(instanceId, fileName),
      });
      saveTextFile(logDownloadName(fileName), content);
    } catch (error) {
      reportError(error as ApiError, `Failed to download ${fileName}`);
    }
  };
}

interface ViewLogModalProps {
  instanceId: string;
  fileName: string;
  onDownload: () => void;
  onDismiss: () => void;
}

/** The whole log in a modal (convention: the console opens a page for it). */
function ViewLogModal({ instanceId, fileName, onDownload, onDismiss }: ViewLogModalProps) {
  const { data: content, error, isPending, refetch } = useLogFileContent(instanceId, fileName);

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="log" onRetry={() => void refetch()} />
      );
    }
    if (isPending) return <LoadingState text="Loading log" />;
    return <pre className="rds-log-content">{content || 'The log file is empty.'}</pre>;
  }

  return (
    <Modal
      visible
      size="max"
      header={fileName}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={onDownload}>Download</Button>
            <Button variant="primary" onClick={onDismiss}>
              Close
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      {renderContent()}
    </Modal>
  );
}

function matchesLog(logFile: LogFile, filteringText: string): boolean {
  return logFile.name.toLowerCase().includes(filteringText.trim().toLowerCase());
}

/** The instance's "Logs" table with "View" and "Download" (built without a capture). */
export function LogsTable({ instanceId }: { instanceId: string }) {
  const { data: logFiles, error, isPending, isFetching, refetch } = useLogFiles(instanceId);
  const downloadLog = useDownloadLog(instanceId);
  const [viewedLog, setViewedLog] = useState<string | null>(null);
  const { items, actions, collectionProps, filterProps, paginationProps } = useCollection(
    logFiles ?? [],
    {
      filtering: {
        filteringFunction: matchesLog,
        empty: <EmptyState title="No logs" description="This DB instance has no log files." />,
        noMatch: (
          <EmptyState
            title="No matches"
            description="No logs match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize: DEFAULT_PAGE_SIZE },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
      selection: { trackBy: 'name' },
    },
  );
  const selectedName = collectionProps.selectedItems?.[0]?.name ?? null;

  if (error) {
    return <ResourceErrorAlert error={error} resourceLabel="logs" onRetry={() => void refetch()} />;
  }

  return (
    <>
      <Table
        {...collectionProps}
        items={items}
        selectionType="single"
        loading={isPending}
        loadingText="Loading logs"
        variant="container"
        ariaLabels={{
          selectionGroupLabel: 'Items selection',
          itemSelectionLabel: (_selection, logFile) => `Select ${logFile.name}`,
        }}
        header={
          <Header
            counter={logFiles ? `(${logFiles.length})` : undefined}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh logs"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button disabled={!selectedName} onClick={() => setViewedLog(selectedName)}>
                  View
                </Button>
                <Button
                  disabled={!selectedName}
                  onClick={() => selectedName && void downloadLog(selectedName)}
                >
                  Download
                </Button>
              </SpaceBetween>
            }
          >
            Logs
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Filter logs"
            filteringAriaLabel="Filter logs"
          />
        }
        pagination={<Pagination {...paginationProps} />}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Name',
            cell: (logFile) => logFile.name,
            sortingField: 'name',
            isRowHeader: true,
          },
          {
            id: 'lastWritten',
            header: 'Last written',
            cell: (logFile) => formatDateTime(logFile.lastWritten),
            sortingField: 'lastWritten',
          },
          {
            id: 'size',
            header: 'Size',
            cell: (logFile) => formatBytes(logFile.size),
            sortingField: 'size',
          },
        ]}
      />
      {viewedLog && (
        <ViewLogModal
          instanceId={instanceId}
          fileName={viewedLog}
          onDownload={() => void downloadLog(viewedLog)}
          onDismiss={() => setViewedLog(null)}
        />
      )}
    </>
  );
}
