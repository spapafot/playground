import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { S3ResourceTable } from '../shared/S3ResourceTable';
import {
  completedPercent,
  formatFailed,
  formatListStatus,
  formatOperation,
  isFinished,
  statusType,
} from './batch-job-format';
import { batchJobPaths } from './batch-jobs-paths';
import { useBatchJobs } from './batch-jobs-queries';
import type { BatchJobStatus, BatchJobSummary } from './batch-jobs-types';
import { CancelBatchJobModal, RunBatchJobModal, UpdatePriorityModal } from './BatchJobModals';

type OpenModal =
  | { kind: 'run'; id: string }
  | { kind: 'cancel'; id: string }
  | { kind: 'priority'; id: string; priority: number }
  | null;

const ALL_STATUSES = { value: 'all', label: 'All statuses' };
const STATUS_FILTERS: BatchJobStatus[] = [
  'Active',
  'Cancelled',
  'Complete',
  'Failed',
  'New',
  'Preparing',
  'Ready',
  'Suspended',
];
const STATUS_OPTIONS = [
  ALL_STATUSES,
  ...STATUS_FILTERS.map((status) => ({ value: status as string, label: formatListStatus(status) })),
];

export function BatchJobListPage() {
  const navigate = useNavigate();
  const query = useBatchJobs();
  const [status, setStatus] = useState(ALL_STATUSES.value);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const closeModal = () => setOpenModal(null);
  const shownJobs = query.data?.filter(
    (job) => status === ALL_STATUSES.value || job.status === status,
  );

  function renderActions(job: BatchJobSummary | undefined) {
    const isOpen = job !== undefined && !isFinished(job.status);
    return (
      <SpaceBetween direction="horizontal" size="xs">
        <Button
          disabled={job?.status !== 'Suspended'}
          onClick={() => job && setOpenModal({ kind: 'run', id: job.id })}
        >
          Run job
        </Button>
        <Button
          disabled={!isOpen}
          onClick={() =>
            job && setOpenModal({ kind: 'priority', id: job.id, priority: job.priority })
          }
        >
          Update priority
        </Button>
        <Button
          disabled={!isOpen}
          onClick={() => job && setOpenModal({ kind: 'cancel', id: job.id })}
        >
          Cancel job
        </Button>
        <Button variant="primary" onClick={() => navigate(batchJobPaths.create)}>
          Create job
        </Button>
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout header={<Header variant="h1">Batch Operations</Header>}>
      <S3ResourceTable
        title="Jobs"
        resourceLabel="jobs"
        infoTopic="Batch Operations jobs"
        description="A job runs a single operation on many objects. Jobs can't be deleted."
        query={{ ...query, data: shownJobs }}
        itemKey={(job) => job.id}
        searchText={(job) => `${job.id} ${job.description ?? ''}`}
        filterPlaceholder="Find jobs by ID or description"
        filterControl={
          <Select
            ariaLabel="Filter by status"
            selectedOption={
              STATUS_OPTIONS.find((option) => option.value === status) ?? ALL_STATUSES
            }
            options={STATUS_OPTIONS}
            onChange={({ detail }) => setStatus(detail.selectedOption.value ?? ALL_STATUSES.value)}
          />
        }
        emptyDescription="You don't have any jobs to display."
        emptyAction={<Button onClick={() => navigate(batchJobPaths.create)}>Create job</Button>}
        defaultSortingField="creationTime"
        isSortedDescending
        renderActions={renderActions}
        columnDefinitions={[
          {
            id: 'id',
            header: 'Job ID',
            cell: ({ id }) => <RouterLink href={batchJobPaths.detail(id)}>{id}</RouterLink>,
            sortingField: 'id',
            minWidth: 170,
            isRowHeader: true,
          },
          {
            id: 'status',
            header: 'Status',
            cell: (job) => (
              <StatusIndicator type={statusType(job.status)}>
                {formatListStatus(job.status)}
              </StatusIndicator>
            ),
            sortingField: 'status',
            minWidth: 130,
          },
          {
            id: 'description',
            header: 'Description',
            cell: ({ description }) => description ?? EMPTY_VALUE,
            sortingField: 'description',
          },
          {
            id: 'operation',
            header: 'Operation',
            cell: ({ operation }) => formatOperation(operation),
            sortingField: 'operation',
          },
          {
            id: 'creationTime',
            header: 'Date created',
            cell: ({ creationTime }) => formatDateTime(creationTime),
            sortingField: 'creationTime',
            minWidth: 180,
          },
          {
            id: 'totalTasks',
            header: 'Total objects',
            cell: ({ totalTasks }) => totalTasks,
            sortingField: 'totalTasks',
          },
          { id: 'complete', header: '% Complete', cell: (job) => `${completedPercent(job)}%` },
          { id: 'failed', header: 'Total failed (rate)', cell: formatFailed },
          {
            id: 'priority',
            header: 'Priority',
            cell: ({ priority }) => priority,
            sortingField: 'priority',
          },
        ]}
      />
      {openModal?.kind === 'run' && <RunBatchJobModal id={openModal.id} onDismiss={closeModal} />}
      {openModal?.kind === 'cancel' && (
        <CancelBatchJobModal id={openModal.id} onDismiss={closeModal} />
      )}
      {openModal?.kind === 'priority' && (
        <UpdatePriorityModal
          id={openModal.id}
          priority={openModal.priority}
          onDismiss={closeModal}
        />
      )}
    </ContentLayout>
  );
}
