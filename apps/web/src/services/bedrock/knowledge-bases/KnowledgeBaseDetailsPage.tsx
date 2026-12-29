import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { iamPaths } from '../../iam/iam-paths';
import { vectorBucketPaths } from '../../s3/vector-buckets/vector-buckets-paths';
import { ResourceTags } from '../components/ResourceTags';
import { DataSourcesTable } from './DataSourcesTable';
import { DeleteKnowledgeBasesModal } from './DeleteKnowledgeBasesModal';
import { EmptySyncsAlert } from './EmptySyncsAlert';
import {
  formatEmbeddingModel,
  formatKnowledgeBaseType,
  formatVectorStoreType,
  knowledgeBaseStatus,
} from './knowledge-bases-format';
import { knowledgeBasesPaths } from './knowledge-bases-paths';
import {
  useDataSources,
  useHasDocuments,
  useKnowledgeBase,
  useKnowledgeBaseTags,
  useSetKnowledgeBaseTags,
} from './knowledge-bases-queries';
import type { KnowledgeBase, VectorStore } from './knowledge-bases-types';
import { toEmptySync, toSyncFailure } from './sync-failures';
import { SyncFailuresAlert } from './SyncFailuresAlert';
import { isMissingResource } from '../bedrock-errors';

const NO_DOCUMENTS_REASON = 'Sync a data source or add documents first.';

function copyable(label: string, value: string | null) {
  return value ? <CopyableValue label={label} value={value} /> : EMPTY_VALUE;
}

function indexItems({
  type,
  vectorBucketName,
  indexName,
  collectionArn,
  fieldMapping,
}: VectorStore) {
  if (type === 'S3_VECTORS') {
    const value =
      vectorBucketName && indexName ? (
        <RouterLink href={vectorBucketPaths.index({ bucketName: vectorBucketName, indexName })}>
          {`${vectorBucketName}/${indexName}`}
        </RouterLink>
      ) : (
        EMPTY_VALUE
      );
    return [{ label: 'S3 vector index', value }];
  }
  if (type !== 'OPENSEARCH_SERVERLESS') return [];
  return [
    { label: 'Collection ARN', value: copyable('Collection ARN', collectionArn) },
    { label: 'Vector index name', value: indexName ?? EMPTY_VALUE },
    { label: 'Vector field name', value: fieldMapping?.vectorField || EMPTY_VALUE },
    { label: 'Text field name', value: fieldMapping?.textField || EMPTY_VALUE },
    {
      label: 'Bedrock-managed metadata field name',
      value: fieldMapping?.metadataField || EMPTY_VALUE,
    },
  ];
}

/** Only a Knowledge Base with its own vector store has these. */
function vectorStoreItems({ vectorStore }: KnowledgeBase) {
  if (!vectorStore) return [];
  return [
    { label: 'Vector store', value: formatVectorStoreType(vectorStore.type) },
    ...indexItems(vectorStore),
  ];
}

function RoleLink({ roleArn }: { roleArn: string | null }) {
  const roleName = roleArn?.split('/').at(-1);
  if (!roleName) return <>{EMPTY_VALUE}</>;
  return <RouterLink href={iamPaths.role(roleName)}>{roleName}</RouterLink>;
}

function KnowledgeBaseOverview({ knowledgeBase }: { knowledgeBase: KnowledgeBase }) {
  const navigate = useNavigate();
  const status = knowledgeBaseStatus(knowledgeBase.status);
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <Button
              disabled={knowledgeBase.status === 'DELETING'}
              onClick={() => navigate(knowledgeBasesPaths.edit(knowledgeBase.id))}
            >
              Edit
            </Button>
          }
        >
          Knowledge Base (KB) overview
        </Header>
      }
    >
      <KeyValuePairs
        columns={3}
        items={[
          {
            type: 'group',
            items: [
              { label: 'Knowledge Base name', value: knowledgeBase.name },
              { label: 'Service role', value: <RoleLink roleArn={knowledgeBase.roleArn} /> },
              {
                label: 'Knowledge base type',
                value:
                  knowledgeBase.type === 'MANAGED'
                    ? 'Managed vector store'
                    : formatKnowledgeBaseType(knowledgeBase.type),
              },
              {
                label: 'Knowledge Base description',
                value: knowledgeBase.description ?? EMPTY_VALUE,
              },
            ],
          },
          {
            type: 'group',
            items: [
              { label: 'Embeddings model', value: formatEmbeddingModel(knowledgeBase) },
              {
                label: 'Vector dimensions',
                value: knowledgeBase.embeddingDimensions ?? EMPTY_VALUE,
              },
              ...vectorStoreItems(knowledgeBase),
            ],
          },
          {
            type: 'group',
            items: [
              {
                label: 'Status',
                value: <StatusIndicator type={status.type}>{status.label}</StatusIndicator>,
              },
              { label: 'Created date', value: formatDateTime(knowledgeBase.createdAt) },
              {
                label: 'Knowledge Base ID',
                value: copyable('Knowledge Base ID', knowledgeBase.id),
              },
              {
                label: 'Knowledge Base ARN',
                value: copyable('Knowledge Base ARN', knowledgeBase.arn),
              },
              { label: 'Last updated time', value: formatDateTime(knowledgeBase.updatedAt) },
            ],
          },
        ]}
      />
    </Container>
  );
}

function KnowledgeBaseTags({ knowledgeBaseId }: { knowledgeBaseId: string }) {
  return (
    <ResourceTags
      query={useKnowledgeBaseTags(knowledgeBaseId)}
      mutation={useSetKnowledgeBaseTags(knowledgeBaseId)}
      resourceLabel="Knowledge Base"
    />
  );
}

/** Knowledge Base details (docs/screens/bedrock-knowledge-bases.md). */
export function KnowledgeBaseDetailsPage() {
  const { knowledgeBaseId = '' } = useParams();
  const navigate = useNavigate();
  const { data: knowledgeBase, error, isPending, refetch } = useKnowledgeBase(knowledgeBaseId);
  const dataSources = useDataSources(knowledgeBaseId);
  const hasDocuments = useHasDocuments(knowledgeBaseId, dataSources);
  const [isDeleting, setIsDeleting] = useState(false);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Knowledge Base not found"
        message={`No Knowledge Base has the ID ${knowledgeBaseId}.`}
        backHref={knowledgeBasesPaths.list}
        backText="View Knowledge Bases (KB)"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="Knowledge Base"
          onRetry={() => void refetch()}
        />
      );
    }
    if (isPending || !knowledgeBase) return <LoadingState text="Loading Knowledge Base" />;
    const failures = (dataSources.data ?? []).flatMap(
      (dataSource) => toSyncFailure(dataSource, dataSource.latestIngestionJob) ?? [],
    );
    const emptySyncs = (dataSources.data ?? []).flatMap(
      (dataSource) => toEmptySync(dataSource, dataSource.latestIngestionJob) ?? [],
    );
    return (
      <SpaceBetween size="l">
        {knowledgeBase.failureReasons.length > 0 && (
          <Alert type="error" header="The Knowledge Base reported failures">
            {knowledgeBase.failureReasons.join(' ')}
          </Alert>
        )}
        {failures.length > 0 && (
          <SyncFailuresAlert failures={failures} vectorStore={knowledgeBase.vectorStore} />
        )}
        {emptySyncs.length > 0 && <EmptySyncsAlert syncs={emptySyncs} />}
        <KnowledgeBaseOverview knowledgeBase={knowledgeBase} />
        <DataSourcesTable knowledgeBaseId={knowledgeBase.id} />
        <KnowledgeBaseTags knowledgeBaseId={knowledgeBase.id} />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            knowledgeBase && (
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={knowledgeBase.status === 'DELETING'}
                  onClick={() => setIsDeleting(true)}
                >
                  Delete
                </Button>
                <Button
                  disabled={knowledgeBase.status === 'DELETING' || !hasDocuments}
                  disabledReason={hasDocuments === false ? NO_DOCUMENTS_REASON : undefined}
                  onClick={() => navigate(knowledgeBasesPaths.test(knowledgeBase.id))}
                >
                  Test
                </Button>
              </SpaceBetween>
            )
          }
        >
          {knowledgeBase?.name ?? knowledgeBaseId}
        </Header>
      }
    >
      {renderContent()}
      {isDeleting && knowledgeBase && (
        <DeleteKnowledgeBasesModal
          knowledgeBases={[knowledgeBase]}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(knowledgeBasesPaths.list)}
        />
      )}
    </ContentLayout>
  );
}
