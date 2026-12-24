import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatCognitoTimeAgo } from '../../cognito-format';
import { ConfirmActionModal } from '../components/ConfirmActionModal';
import { formatValue, importJobStatusDisplay } from '../user-format';
import { usersGroupsPaths } from '../users-groups-paths';
import {
  isImportJobRunning,
  useImportJobs,
  useStartImportJob,
  useStopImportJob,
  usersGroupsKeys,
} from '../users-groups-queries';
import type { ImportJobStatus, UserImportJob } from '../users-groups-types';
import { matchCountText } from '../../../../utils/match-count';

const RESOURCE_LABEL = 'import jobs';
/** StopUserImportJob refuses a job that is not running. */
const STOPPABLE_STATUSES: ReadonlySet<ImportJobStatus> = new Set(['Pending', 'InProgress']);
const STATUS_COLUMN_MIN_WIDTH = 140;
const IMPORT_DESCRIPTION =
  'View and create user CSV import jobs. Amazon Cognito can import users into this user pool ' +
  'from a specially-formatted CSV file. You can import users with password hashes to allow ' +
  'immediate sign-in without a password reset.';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<UserImportJob>[] = [
  { id: 'jobName', header: 'Job name', cell: (job) => job.jobName, isRowHeader: true },
  {
    id: 'status',
    header: 'Status',
    cell: (job) => {
      const { type, label } = importJobStatusDisplay(job.status);
      return <StatusIndicator type={type}>{label}</StatusIndicator>;
    },
    // Keeps "Succeeded" and "In progress" on one line when the other cells wrap
    minWidth: STATUS_COLUMN_MIN_WIDTH,
  },
  { id: 'importedUsers', header: 'Imported users', cell: (job) => job.importedUsers },
  { id: 'skippedUsers', header: 'Skipped users', cell: (job) => job.skippedUsers },
  { id: 'failedUsers', header: 'Failed users', cell: (job) => job.failedUsers },
  // The emulator writes no log group for an import job
  { id: 'logs', header: 'CloudWatch logs', cell: () => EMPTY_VALUE },
  {
    id: 'creationDate',
    header: 'Created time',
    cell: (job) => formatCognitoTimeAgo(job.creationDate),
    sortingField: 'creationDate',
  },
  {
    id: 'importUserPassword',
    header: 'Import user password',
    // The hashing algorithm of the CSV's password_hash column; Playground creates jobs without one
    cell: (job) => formatValue(job.passwordHashingAlgorithm),
  },
];

/** Refreshes the users once the last running job finishes, so imported users appear. */
function useRefreshUsersAfterImport(poolId: string, isRunning: boolean): void {
  const queryClient = useQueryClient();
  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && !isRunning) {
      void queryClient.invalidateQueries({ queryKey: usersGroupsKeys.users(poolId) });
    }
    wasRunning.current = isRunning;
  }, [isRunning, poolId, queryClient]);
}

/** The "Import users" table of the users page. Statuses refresh while a job runs. */
export function ImportJobsTable({ poolId }: { poolId: string }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const jobs = useImportJobs(poolId);
  const startJob = useStartImportJob(poolId);
  const stopJob = useStopImportJob(poolId);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [stoppingJob, setStoppingJob] = useState<UserImportJob | null>(null);
  const createJobPath = usersGroupsPaths.createImportJob(poolId);
  useRefreshUsersAfterImport(poolId, jobs.data?.some(isImportJobRunning) ?? false);

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(jobs.data ?? [], {
      filtering: {
        filteringFunction: (job, text) =>
          job.jobName.toLowerCase().includes(text.trim().toLowerCase()),
        empty: (
          <EmptyState
            title="No user import jobs found"
            description="Import users into this user pool from a CSV file."
            action={<Button onClick={() => navigate(createJobPath)}>Create import job</Button>}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No import jobs match the search."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: {
        defaultState: { sortingColumn: { sortingField: 'creationDate' }, isDescending: true },
      },
      selection: { trackBy: 'jobId' },
    });
  // The selection keeps the row as it was selected; the status comes from the latest list
  const selectedId = collectionProps.selectedItems?.[0]?.jobId;
  const selectedJob = jobs.data?.find((job) => job.jobId === selectedId);

  function start(job: UserImportJob): void {
    startJob.mutate(job.jobId, {
      onSuccess: () => notify({ type: 'success', content: `Import job ${job.jobName} started.` }),
      onError: (error) => reportError(error, `Failed to start import job ${job.jobName}`),
    });
  }

  function stop(job: UserImportJob): void {
    stopJob.mutate(job.jobId, {
      onSuccess: () => notify({ type: 'success', content: `Import job ${job.jobName} stopped.` }),
      onError: (error) => reportError(error, `Failed to stop import job ${job.jobName}`),
      onSettled: () => setStoppingJob(null),
    });
  }

  return (
    <SpaceBetween size="m">
      {jobs.error && (
        <ResourceErrorAlert
          error={jobs.error}
          resourceLabel={RESOURCE_LABEL}
          onRetry={() => void jobs.refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={COLUMN_DEFINITIONS}
        variant="container"
        wrapLines
        selectionType="single"
        trackBy="jobId"
        loading={jobs.isPending}
        loadingText="Loading import jobs"
        ariaLabels={{
          selectionGroupLabel: 'Items selection',
          itemSelectionLabel: (_selection, job) => `Select ${job.jobName}`,
          tableLabel: 'Import users',
        }}
        header={
          <Header
            variant="h2"
            counter={`(${jobs.data?.length ?? 0})`}
            info={<InfoLink topic="Import users" />}
            description={IMPORT_DESCRIPTION}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh import jobs"
                  loading={jobs.isFetching && !jobs.isPending}
                  onClick={() => void jobs.refetch()}
                />
                <Button
                  disabled={selectedJob?.status !== 'Created'}
                  loading={startJob.isPending}
                  onClick={() => selectedJob && start(selectedJob)}
                >
                  Start
                </Button>
                <Button
                  disabled={!selectedJob || !STOPPABLE_STATUSES.has(selectedJob.status)}
                  onClick={() => setStoppingJob(selectedJob ?? null)}
                >
                  Stop
                </Button>
                <Button onClick={() => navigate(createJobPath)}>Create import job</Button>
              </SpaceBetween>
            }
          >
            Import users
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Search import jobs by job name"
            filteringAriaLabel="Search import jobs by job name"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
          />
        }
      />
      {stoppingJob && (
        <ConfirmActionModal
          header="Stop import job?"
          confirmLabel="Stop"
          loading={stopJob.isPending}
          onConfirm={() => stop(stoppingJob)}
          onDismiss={() => setStoppingJob(null)}
        >
          Stop the import job <b>{stoppingJob.jobName}</b>? Users it has already imported stay in
          the user pool. A stopped job cannot be started again.
        </ConfirmActionModal>
      )}
    </SpaceBetween>
  );
}
