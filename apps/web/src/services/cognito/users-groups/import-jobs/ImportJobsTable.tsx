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
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { cloudwatchPaths } from '../../../cloudwatch/cloudwatch-paths';
import { formatCognitoTimeAgo } from '../../cognito-format';
import { useUserPool } from '../../cognito-queries';
import type { UserPoolDetail } from '../../cognito-types';
import { findSelectedRow } from '../../selected-row';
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
const NAME_COLUMN_MIN_WIDTH = 200;
const STATUS_COLUMN_MIN_WIDTH = 140;
const IMPORT_DESCRIPTION =
  'View and create user CSV import jobs. Amazon Cognito can import users into this user pool ' +
  'from a specially-formatted CSV file. You can import users with password hashes to allow ' +
  'immediate sign-in without a password reset.';

/** What a log group name may hold. A pool name with a space gets no log group. */
const LOG_GROUP_NAME_PATTERN = /^[\w./#-]+$/;

/** One line for each row of the CSV, in a stream of the job. Null before the job has started. */
function logStreamHref(job: UserImportJob, pool: UserPoolDetail | undefined): string | null {
  if (!pool || job.startDate === null || !LOG_GROUP_NAME_PATTERN.test(pool.name)) return null;
  const logGroupName = `/aws/cognito/userpools/${pool.id}/${pool.name}`;
  return cloudwatchPaths.logStream(logGroupName, `${job.jobId}/${job.jobName}`);
}

function columnDefinitions(
  pool: UserPoolDetail | undefined,
): TableProps.ColumnDefinition<UserImportJob>[] {
  return [
    {
      id: 'jobName',
      header: 'Job name',
      cell: (job) => job.jobName,
      isRowHeader: true,
      // A narrow column breaks a name at each of its hyphens
      minWidth: NAME_COLUMN_MIN_WIDTH,
    },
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
    {
      id: 'logs',
      header: 'CloudWatch logs',
      cell: (job) => {
        const href = logStreamHref(job, pool);
        return href ? <RouterLink href={href}>View logs</RouterLink> : EMPTY_VALUE;
      },
    },
    {
      id: 'creationDate',
      header: 'Created time',
      cell: (job) => formatCognitoTimeAgo(job.creationDate),
      sortingField: 'creationDate',
    },
    {
      id: 'importUserPassword',
      header: 'Import user password',
      // The hashing algorithm of the CSV's password_hash column, for a job that has one
      cell: (job) => formatValue(job.passwordHashingAlgorithm),
    },
  ];
}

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
  const pool = useUserPool(poolId);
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
  const selectedJob = findSelectedRow(jobs.data, collectionProps.selectedItems, 'jobId');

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
        columnDefinitions={columnDefinitions(pool.data)}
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
