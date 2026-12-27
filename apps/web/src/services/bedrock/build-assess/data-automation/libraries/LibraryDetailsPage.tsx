import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../../../components/CopyableValue';
import { LoadingState } from '../../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../../config';
import { formatDateTime } from '../../../../../utils/format';
import { isMissingResource } from '../../../bedrock-errors';
import { ResourceTags } from '../../../components/ResourceTags';
import { StatusCell } from '../../../components/StatusCell';
import { buildAssessPaths } from '../../build-assess-paths';
import { useDataAutomationTags, useSetDataAutomationTags } from '../../build-assess-queries';
import { AssociatedProjectsTable } from './AssociatedProjectsTable';
import { DeleteLibraryModal } from './DeleteLibraryModal';
import { EditLibraryModal } from './EditLibraryModal';
import { formatOperation, jobStatus, libraryStatus } from './library-format';
import { useLibrary } from './library-queries';
import type { IngestionJob, Library } from './library-types';
import { LibraryNotFound } from './LibraryNotFound';
import { VocabulariesTable } from './VocabulariesTable';

function LibraryOverview({ library }: { library: Library }) {
  return (
    <Container header={<Header variant="h2">Library details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Library name', value: library.name },
          { label: 'Library ID', value: library.id },
          {
            label: 'Library ARN',
            value: <CopyableValue label="Library ARN" value={library.arn} />,
          },
          { label: 'Description', value: library.description ?? EMPTY_VALUE },
          { label: 'Status', value: <StatusCell status={libraryStatus(library.status)} /> },
          { label: 'KMS key', value: library.kmsKeyId ?? EMPTY_VALUE },
          { label: 'Created', value: formatDateTime(library.createdAt) },
        ]}
      />
    </Container>
  );
}

/** Playground adds this table: a change of a list shows only when its job has ended. */
function IngestionJobsTable({ jobs }: { jobs: readonly IngestionJob[] }) {
  return (
    <Table
      variant="container"
      items={[...jobs]}
      trackBy="arn"
      wrapLines
      ariaLabels={{ tableLabel: 'Ingestion jobs' }}
      header={
        <Header
          counter={`(${jobs.length})`}
          description="Each change of a custom vocabulary list is a job. The emulator writes no result files to the output location."
        >
          Ingestion jobs
        </Header>
      }
      empty="No ingestion jobs"
      columnDefinitions={[
        { id: 'id', header: 'Job ID', cell: (job) => job.id, isRowHeader: true },
        { id: 'operation', header: 'Operation', cell: (job) => formatOperation(job.operation) },
        {
          id: 'status',
          header: 'Status',
          minWidth: 150,
          cell: (job) => (
            <>
              <StatusCell status={jobStatus(job.status)} />
              {job.errorMessage && <div>{job.errorMessage}</div>}
            </>
          ),
        },
        { id: 'createdAt', header: 'Started', cell: (job) => formatDateTime(job.createdAt) },
        { id: 'completedAt', header: 'Ended', cell: (job) => formatDateTime(job.completedAt) },
        {
          id: 'outputUri',
          header: 'Output location',
          cell: (job) => job.outputUri ?? EMPTY_VALUE,
        },
      ]}
    />
  );
}

function LibraryTags({ arn }: { arn: string }) {
  return (
    <ResourceTags
      query={useDataAutomationTags('libraries', arn)}
      mutation={useSetDataAutomationTags('libraries', arn)}
      resourceLabel="library"
    />
  );
}

/** Built without a capture, from the steps in the AWS docs. Refreshes while a job runs. */
export function LibraryDetailsPage() {
  const { libraryArn = '' } = useParams();
  const navigate = useNavigate();
  const { data: library, error, refetch } = useLibrary(libraryArn);
  const [isEditing, setIsEditing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  if (isMissingResource(error)) return <LibraryNotFound arn={libraryArn} />;

  function renderContent() {
    if (library) {
      return (
        <SpaceBetween size="l">
          <LibraryOverview library={library} />
          <VocabulariesTable library={library} />
          <AssociatedProjectsTable library={library} />
          <IngestionJobsTable jobs={library.ingestionJobs} />
          <LibraryTags arn={library.arn} />
        </SpaceBetween>
      );
    }
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="library" onRetry={() => void refetch()} />
      );
    }
    return <LoadingState text="Loading library" />;
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            library && (
              <SpaceBetween direction="horizontal" size="xs">
                <Button onClick={() => setIsDeleting(true)}>Delete library</Button>
                <Button onClick={() => setIsEditing(true)}>Edit</Button>
              </SpaceBetween>
            )
          }
        >
          {library?.name ?? libraryArn}
        </Header>
      }
    >
      {renderContent()}
      {isEditing && library && (
        <EditLibraryModal library={library} onDismiss={() => setIsEditing(false)} />
      )}
      {isDeleting && library && (
        <DeleteLibraryModal
          library={library}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(buildAssessPaths.libraries)}
        />
      )}
    </ContentLayout>
  );
}
