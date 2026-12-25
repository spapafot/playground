import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import ProgressBar from '@cloudscape-design/components/progress-bar';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { s3Paths } from '../s3-paths';
import { ResourceGuard } from '../shared/ResourceGuard';
import { ResourceTagsSection } from '../shared/ResourceTagsSection';
import {
  completedPercent,
  formatFailed,
  formatOperation,
  formatStatus,
  isFinished,
  parseObjectArn,
  statusType,
} from './batch-job-format';
import { batchJobPaths } from './batch-jobs-paths';
import { useBatchJob, useSetBatchJobTags } from './batch-jobs-queries';
import type { BatchJobDetail, BatchJobManifest } from './batch-jobs-types';
import { CancelBatchJobModal, RunBatchJobModal, UpdatePriorityModal } from './BatchJobModals';
import { STORAGE_CLASS_OPTIONS } from './create/storage-class-options';

/** The label the API gives the storage class of a copy. */
const STORAGE_CLASS_SETTING = 'Storage class';

function bucketLink(bucket: string) {
  return <RouterLink href={s3Paths.bucket(bucket)}>{bucket}</RouterLink>;
}

/** The object's S3 URI, linked to its page, as the user typed it in the wizard. */
function objectLink(arn: string) {
  const location = parseObjectArn(arn);
  if (!location) return arn;
  return (
    <RouterLink href={s3Paths.object(location.bucket, { key: location.key })}>
      {`s3://${location.bucket}/${location.key}`}
    </RouterLink>
  );
}

/** The API names the storage class by its code; the wizard showed its name. */
function formatSettingValue([label, value]: [string, string]): string {
  if (!value) return EMPTY_VALUE;
  if (label !== STORAGE_CLASS_SETTING) return value;
  return STORAGE_CLASS_OPTIONS.find((option) => option.value === value)?.label ?? value;
}

function JobStatusContainer({ job }: { job: BatchJobDetail }) {
  return (
    <Container header={<Header variant="h2">Status</Header>}>
      <SpaceBetween size="l">
        {/* Three columns leave the longest status room for one line */}
        <KeyValuePairs
          columns={3}
          items={[
            {
              label: 'Status',
              value: (
                // Wrapped, the indicator would break the status inside a word
                <StatusIndicator type={statusType(job.status)} wrapText={false}>
                  {formatStatus(job)}
                </StatusIndicator>
              ),
            },
            { label: 'Total objects listed in manifest', value: job.totalTasks },
            { label: '% Complete', value: `${completedPercent(job)}%` },
            { label: 'Total failed (rate)', value: formatFailed(job) },
          ]}
        />
        {!job.isAwaitingConfirmation && !isFinished(job.status) && (
          <ProgressBar value={completedPercent(job)} label="Tasks run" />
        )}
        {job.failureReasons.map(({ code, reason }) => (
          <Alert key={`${code}-${reason}`} type="error" header={code}>
            {reason}
          </Alert>
        ))}
      </SpaceBetween>
    </Container>
  );
}

function manifestItems(manifest: BatchJobManifest | null) {
  if (!manifest) return [];
  if (manifest.source === 'object') {
    return [
      {
        label: 'Manifest object',
        value: objectLink(manifest.objectArn),
      },
      { label: 'Manifest format', value: 'CSV' },
      { label: 'Manifest fields', value: manifest.fields.join(', ') },
      { label: 'Manifest object ETag', value: manifest.etag },
    ];
  }
  return [
    { label: 'Source bucket', value: bucketLink(manifest.bucket) },
    { label: 'Object filters', value: manifest.filters.join(', ') || 'None' },
    {
      label: 'Saved object list',
      value: manifest.savedTo ? objectLink(manifest.savedTo) : EMPTY_VALUE,
    },
  ];
}

function JobSettings({ job }: { job: BatchJobDetail }) {
  const setTags = useSetBatchJobTags(job.id);
  const { report } = job;

  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Overview</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Operation', value: formatOperation(job.operation) },
            ...job.operationSettings.map((setting) => ({
              label: setting[0],
              value: formatSettingValue(setting),
            })),
            { label: 'Description', value: job.description ?? EMPTY_VALUE },
            { label: 'Priority', value: job.priority },
            { label: 'Date created', value: formatDateTime(job.creationTime) },
            { label: 'Termination date', value: formatDateTime(job.terminationDate) },
            { label: 'Job ARN', value: <CopyableValue label="Job ARN" value={job.arn} /> },
            { label: 'IAM role', value: job.roleArn ?? EMPTY_VALUE },
          ]}
        />
      </Container>
      <Container header={<Header variant="h2">Object list</Header>}>
        <KeyValuePairs columns={3} items={manifestItems(job.manifest)} />
      </Container>
      <Container header={<Header variant="h2">Completion report</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Completion report', value: report.isEnabled ? 'Enabled' : 'Disabled' },
            ...(report.isEnabled
              ? [
                  {
                    label: 'Report scope',
                    value: report.scope === 'FailedTasksOnly' ? 'Failed tasks only' : 'All tasks',
                  },
                  {
                    label: 'Report destination',
                    value: report.bucket ? (
                      <RouterLink href={s3Paths.folder(report.bucket, reportFolder(job))}>
                        {`s3://${report.bucket}/${reportFolder(job)}`}
                      </RouterLink>
                    ) : (
                      EMPTY_VALUE
                    ),
                  },
                ]
              : []),
          ]}
        />
      </Container>
      <ResourceTagsSection resourceType="job" tags={job.tags} mutation={setTags} />
    </SpaceBetween>
  );
}

/** S3 writes the report below "<prefix>/job-<job ID>/". */
function reportFolder({ id, report }: BatchJobDetail): string {
  return `${report.prefix ? `${report.prefix}/` : ''}job-${id}/`;
}

type OpenModal = 'run' | 'cancel' | 'priority' | null;

export function BatchJobPage() {
  const { job: id = '' } = useParams();
  const query = useBatchJob(id);
  const job = query.data;
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const closeModal = () => setOpenModal(null);
  const isOpen = job !== undefined && !isFinished(job.status);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button disabled={!isOpen} onClick={() => setOpenModal('priority')}>
                Update priority
              </Button>
              <Button disabled={!isOpen} onClick={() => setOpenModal('cancel')}>
                Cancel job
              </Button>
              <Button
                variant="primary"
                disabled={!job?.isAwaitingConfirmation}
                onClick={() => setOpenModal('run')}
              >
                Run job
              </Button>
            </SpaceBetween>
          }
        >
          {id}
        </Header>
      }
    >
      <ResourceGuard
        resourceType="job"
        resourceName={id}
        query={query}
        listPath={batchJobPaths.list}
        listText="View all jobs"
      >
        {(loadedJob) => (
          <SpaceBetween size="l">
            <JobStatusContainer job={loadedJob} />
            <JobSettings job={loadedJob} />
          </SpaceBetween>
        )}
      </ResourceGuard>
      {openModal === 'run' && <RunBatchJobModal id={id} onDismiss={closeModal} />}
      {openModal === 'cancel' && <CancelBatchJobModal id={id} onDismiss={closeModal} />}
      {openModal === 'priority' && job && (
        <UpdatePriorityModal id={id} priority={job.priority} onDismiss={closeModal} />
      )}
    </ContentLayout>
  );
}
