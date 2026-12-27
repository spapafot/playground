import Alert from '@cloudscape-design/components/alert';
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
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { NoTrainingAlert } from '../components/NoTrainingAlert';
import {
  DataContainer,
  HyperparametersContainer,
  VpcContainer,
} from '../components/CustomizationDetails';
import { OutputModelLink } from '../components/OutputModelLink';
import { StatusCell } from '../../components/StatusCell';
import { useBaseModels } from '../components/use-base-models';
import {
  arnLastSegment,
  formatCustomizationType,
  isJobStoppable,
  jobStatus,
  sourceModelItems,
} from '../customization-format';
import { customizationPaths } from '../customization-paths';
import { useCustomizationJob } from '../customization-queries';
import type { CustomizationJob } from '../customization-types';
import { StopCustomizationJobModal } from './StopCustomizationJobModal';
import { isMissingResource } from '../../bedrock-errors';

function JobContent({ job }: { job: CustomizationJob }) {
  const baseModels = useBaseModels();
  return (
    <SpaceBetween size="l">
      <NoTrainingAlert />
      {job.status === 'Failed' && (
        <Alert type="error" header="The job failed">
          {job.failureMessage ?? 'The emulator gave no reason.'}
        </Alert>
      )}
      <Container header={<Header variant="h2">Job details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Job name', value: job.name },
            { label: 'Job ARN', value: <CopyableValue label="Job ARN" value={job.arn} /> },
            { label: 'Status', value: <StatusCell status={jobStatus(job.status)} /> },
            { label: 'Job type', value: formatCustomizationType(job.customizationType) },
            ...sourceModelItems('Source model', job, baseModels),
            { label: 'Custom model name', value: <OutputModelLink job={job} /> },
            { label: 'Service role', value: job.roleArn ?? EMPTY_VALUE },
            { label: 'KMS key', value: job.kmsKeyArn ?? 'AWS owned key' },
            { label: 'Creation time', value: formatDateTime(job.creationTime) },
            { label: 'Last modified time', value: formatDateTime(job.lastModifiedTime) },
            { label: 'End time', value: formatDateTime(job.endTime) },
          ]}
        />
      </Container>
      <DataContainer
        trainingDataS3Uri={job.trainingDataS3Uri}
        invocationLogs={job.invocationLogs}
        validationDataS3Uris={job.validationDataS3Uris}
        outputDataS3Uri={job.outputDataS3Uri}
      />
      {/* A distillation job takes none */}
      {!job.distillation && <HyperparametersContainer hyperParameters={job.hyperParameters} />}
      {job.vpc && <VpcContainer vpc={job.vpc} />}
    </SpaceBetween>
  );
}

/** Built without a capture. The page refreshes by itself while the job runs. */
export function CustomizationJobDetailPage() {
  const { jobArn = '' } = useParams();
  const { data: job, error, isPending, refetch } = useCustomizationJob(jobArn);
  const [isStopping, setIsStopping] = useState(false);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Customization job not found"
        message={`Customization job ${arnLastSegment(jobArn)} does not exist in the emulator.`}
        backHref={customizationPaths.customModels}
        backText="Go to Custom models"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="customization job"
          onRetry={() => void refetch()}
        />
      );
    }
    if (isPending || !job) return <LoadingState text="Loading customization job" />;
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
          {job?.name ?? arnLastSegment(jobArn)}
        </Header>
      }
    >
      {renderContent()}
      {isStopping && job && (
        <StopCustomizationJobModal job={job} onDismiss={() => setIsStopping(false)} />
      )}
    </ContentLayout>
  );
}
