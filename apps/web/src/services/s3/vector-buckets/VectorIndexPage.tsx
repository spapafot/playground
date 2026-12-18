import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { EncryptionSection } from '../shared/EncryptionSection';
import { ResourceGuard } from '../shared/ResourceGuard';
import { ResourceTagsSection } from '../shared/ResourceTagsSection';
import { useTabParam } from '../shared/use-tab-param';
import { QueryTab } from './QueryTab';
import { vectorBucketPaths } from './vector-buckets-paths';
import { useSetVectorIndexTags, useVectorIndex } from './vector-buckets-queries';
import type { VectorIndexDetail, VectorIndexId } from './vector-buckets-types';
import { DeleteVectorIndexModal } from './VectorBucketModals';
import { TextSearchFieldsSection } from './TextSearchFieldsSection';
import { DISTANCE_METRIC_NAMES, INDEX_MODE_NAMES } from './vector-text';
import { VectorsTab } from './VectorsTab';

const TAB_IDS = ['vectors', 'query', 'properties'] as const;

function PropertiesTab({ index, id }: { index: VectorIndexDetail; id: VectorIndexId }) {
  const setTags = useSetVectorIndexTags(id);

  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Vector index overview</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            {
              label: 'Amazon Resource Name (ARN)',
              value: <CopyableValue label="Vector index ARN" value={index.arn} />,
            },
            { label: 'Dimension', value: index.dimension ?? EMPTY_VALUE },
            {
              label: 'Distance metric',
              value: DISTANCE_METRIC_NAMES[index.distanceMetric] ?? index.distanceMetric,
            },
            { label: 'Creation date', value: formatDateTime(index.creationDate) },
            { label: 'Data type', value: index.dataType },
            { label: 'Index mode', value: INDEX_MODE_NAMES[index.indexMode] ?? index.indexMode },
            {
              label: 'Non-filterable metadata keys',
              value: index.nonFilterableMetadataKeys.join(', ') || EMPTY_VALUE,
            },
          ]}
        />
      </Container>
      <TextSearchFieldsSection index={index} id={id} />
      <EncryptionSection
        title="Encryption"
        description="The encryption of a vector index can't be changed after it is created."
        encryption={index.encryption}
      />
      <ResourceTagsSection resourceType="vector index" tags={index.tags} mutation={setTags} />
    </SpaceBetween>
  );
}

export function VectorIndexPage() {
  const { bucket: bucketName = '', index: indexName = '' } = useParams();
  const id = { bucketName, indexName };
  const navigate = useNavigate();
  const query = useVectorIndex(id);
  const { activeTabId, openTab } = useTabParam(TAB_IDS);
  const [isDeleting, setIsDeleting] = useState(false);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            isNotFound(query.error) ? undefined : (
              <Button disabled={!query.data} onClick={() => setIsDeleting(true)}>
                Delete index
              </Button>
            )
          }
        >
          {indexName}
        </Header>
      }
    >
      <ResourceGuard
        resourceType="vector index"
        resourceName={indexName}
        query={query}
        listPath={vectorBucketPaths.bucket(bucketName)}
        listText={`View the vector indexes of ${bucketName}`}
      >
        {(index) => (
          <Tabs
            ariaLabel="Vector index sections"
            activeTabId={activeTabId}
            onChange={({ detail }) => openTab(detail.activeTabId)}
            tabs={[
              { id: 'vectors', label: 'Vectors', content: <VectorsTab index={index} id={id} /> },
              { id: 'query', label: 'Query', content: <QueryTab index={index} id={id} /> },
              {
                id: 'properties',
                label: 'Properties',
                content: <PropertiesTab index={index} id={id} />,
              },
            ]}
          />
        )}
      </ResourceGuard>
      {isDeleting && (
        <DeleteVectorIndexModal
          id={id}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(vectorBucketPaths.bucket(bucketName))}
        />
      )}
    </ContentLayout>
  );
}
