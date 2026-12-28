import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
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
import { ENTITY_TYPES, formatOperation, jobStatus, libraryStatus } from './library-format';
import { useLibrary } from './library-queries';
import type { IngestionJob, Library } from './library-types';
import { LibraryNotFound } from './LibraryNotFound';
import { VocabulariesTable } from './VocabulariesTable';

/** "Description" and "KMS key" are Playground's own. */
function LibraryOverview({ library }: { library: Library }) {
  return (
    <Container>
      <ColumnLayout columns={4} variant="text-grid">
        <KeyValuePairs
          items={[
            {
              label: 'Library ID',
              value: <CopyableValue label="Library ID" value={library.id} />,
            },
            { label: 'Status', value: <StatusCell status={libraryStatus(library.status)} /> },
          ]}
        />
        <KeyValuePairs
          items={[{ label: 'ARN', value: <CopyableValue label="ARN" value={library.arn} /> }]}
        />
        <KeyValuePairs
          items={[
            { label: 'Entity types', value: ENTITY_TYPES },
            { label: 'Description', value: library.description ?? EMPTY_VALUE },
          ]}
        />
        <KeyValuePairs
          items={[
            { label: 'Created on', value: formatDateTime(library.createdAt) },
            { label: 'KMS key', value: library.kmsKeyId ?? EMPTY_VALUE },
          ]}
        />
      </ColumnLayout>
    </Container>
  );
}

/** The tab is Playground's own: a change of a list shows only when its job has ended. */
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

/** Refreshes while a job runs. */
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
          <AssociatedProjectsTable library={library} />
          <Tabs
            tabs={[
              {
                id: 'vocabulary',
                label: 'Custom vocabulary',
                content: <VocabulariesTable library={library} />,
              },
              {
                id: 'jobs',
                label: 'Ingestion jobs',
                content: <IngestionJobsTable jobs={library.ingestionJobs} />,
              },
              { id: 'tags', label: 'Tags', content: <LibraryTags arn={library.arn} /> },
            ]}
          />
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
