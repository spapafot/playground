import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { ResourceNotFound } from '../components/ResourceNotFound';
import { StatusCell } from '../../components/StatusCell';
import { useModelNames } from '../components/use-model-names';
import { formatRecordCounts, formatTimeout, isJobStoppable, jobStatus } from '../inference-format';
import { inferencePaths } from '../inference-paths';
import { useBatchInferenceJob } from '../inference-queries';
import type { BatchInferenceJob } from '../inference-types';
import { StopJobsModal } from './StopJobsModal';
import { isMissingResource } from '../../bedrock-errors';

function S3Location({ uri, label }: { uri: string | null; label: string }) {
  return uri ? <CopyableValue label={label} value={uri} /> : <>{EMPTY_VALUE}</>;
}

function JobContent({ job }: { job: BatchInferenceJob }) {
  const names = useModelNames();
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Job details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Job name', value: job.name },
            { label: 'Job ARN', value: <CopyableValue label="Job ARN" value={job.arn} /> },
            { label: 'Status', value: <StatusCell status={jobStatus(job.status)} /> },
            { label: 'Model', value: names.modelName(job.modelId) },
            { label: 'Invocation type', value: job.invocationType ?? EMPTY_VALUE },
            { label: 'Service role', value: job.roleArn ?? EMPTY_VALUE },
            { label: 'Submission time', value: formatDateTime(job.submitTime) },
            { label: 'Last modified time', value: formatDateTime(job.lastModifiedTime) },
            { label: 'End time', value: formatDateTime(job.endTime) },
            { label: 'Timeout', value: formatTimeout(job.timeoutHours) },
            { label: 'Job expiration time', value: formatDateTime(job.expirationTime) },
            { label: 'Records', value: formatRecordCounts(job.records) },
            { label: 'Message', value: job.message ?? EMPTY_VALUE },
          ]}
        />
      </Container>
      <Container header={<Header variant="h2">Input data</Header>}>
        <KeyValuePairs
          items={[
            {
              label: 'S3 location',
              value: <S3Location uri={job.inputS3Uri} label="Input S3 location" />,
            },
          ]}
        />
      </Container>
      <Container header={<Header variant="h2">Output data</Header>}>
        <KeyValuePairs
          items={[
            {
              label: 'S3 location',
              value: <S3Location uri={job.outputS3Uri} label="Output S3 location" />,
            },
          ]}
        />
      </Container>
    </SpaceBetween>
  );
}

/** Built without a capture. The page refreshes by itself while the job runs. */
export function BatchInferenceJobDetailPage() {
  const { jobId = '' } = useParams();
  const { data: job, error, isPending, refetch } = useBatchInferenceJob(jobId);
  const [isStopping, setIsStopping] = useState(false);

  if (isMissingResource(error)) {
    return (
      <ResourceNotFound
        resourceLabel="Batch inference job"
        id={jobId}
        backHref={inferencePaths.batchJobs}
        backText="Go to Batch inference"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="batch inference job"
          onRetry={() => void refetch()}
        />
      );
    }
    if (isPending || !job) return <LoadingState text="Loading batch inference job" />;
    return <JobContent job={job} />;
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            job &&
            isJobStoppable(job.status) && (
              <Button onClick={() => setIsStopping(true)}>Stop job</Button>
            )
          }
        >
          {job?.name ?? jobId}
        </Header>
      }
    >
      {renderContent()}
      {isStopping && job && <StopJobsModal jobs={[job]} onDismiss={() => setIsStopping(false)} />}
    </ContentLayout>
  );
}
