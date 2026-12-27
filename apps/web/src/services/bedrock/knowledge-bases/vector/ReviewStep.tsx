import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { EMPTY_VALUE } from '../../../../config';
import { formatModelSelection } from '../../components/model-selection';
import { formatDataDeletionPolicy, formatDataSourceType } from '../knowledge-bases-format';
import { formatChunking, toChunkingSettings } from './chunking-form';
import { type DataSourceDraft, formatParser } from './data-source-form';
import { trimOpenSearchStore } from './open-search-store';
import { storeTypeOf, VECTOR_KB_STEP, type VectorKnowledgeBaseValues } from './vector-kb-form';

interface ReviewSectionProps {
  title: string;
  onEdit: () => void;
  children: ReactNode;
}

function ReviewSection({ title, onEdit, children }: ReviewSectionProps) {
  return (
    <SpaceBetween size="xs">
      <Header
        variant="h3"
        actions={
          <Button ariaLabel={`Edit ${title}`} onClick={onEdit}>
            Edit
          </Button>
        }
      >
        {title}
      </Header>
      {children}
    </SpaceBetween>
  );
}

function parserText({ parser, parserModel }: DataSourceDraft): string {
  if (parser !== 'BEDROCK_FOUNDATION_MODEL' || !parserModel) return formatParser(parser);
  return `${formatParser(parser)} (${formatModelSelection(parserModel)})`;
}

function vectorStoreItems(values: VectorKnowledgeBaseValues) {
  if (storeTypeOf(values) === 'OPENSEARCH_SERVERLESS') {
    const store = trimOpenSearchStore(values.openSearchStore);
    return [
      { label: 'Vector store', value: 'Amazon OpenSearch Serverless' },
      { label: 'Collection ARN', value: store.collectionArn },
      { label: 'Vector index name', value: store.indexName },
      { label: 'Vector field name', value: store.vectorField },
      { label: 'Text field name', value: store.textField },
      { label: 'Bedrock-managed metadata field name', value: store.metadataField },
    ];
  }
  if (values.storeMethod === 'EXISTING') {
    return [
      { label: 'Vector store', value: 'Amazon S3 Vectors' },
      { label: 'S3 vector index ARN', value: values.indexArn ?? EMPTY_VALUE },
    ];
  }
  return [
    {
      label: (
        <span>
          Quick create vector store - <i>recommended</i>
        </span>
      ),
      value: 'Amazon S3 Vectors',
    },
    {
      label: 'Encryption key ARN',
      value: values.usesStoreKey ? values.storeKeyArn : EMPTY_VALUE,
    },
  ];
}

interface ReviewStepProps {
  values: VectorKnowledgeBaseValues;
  onEdit: (step: number) => void;
}

export function ReviewStep({ values, onEdit }: ReviewStepProps) {
  const { role, tags, dataSource } = values;
  return (
    <SpaceBetween size="xl">
      <ReviewSection title="Step 1: Provide details" onEdit={() => onEdit(VECTOR_KB_STEP.details)}>
        <Container header={<Header variant="h2">Knowledge Base details</Header>}>
          <KeyValuePairs
            columns={3}
            items={[
              { label: 'Knowledge Base name', value: values.name },
              { label: 'Knowledge Base description', value: values.description || EMPTY_VALUE },
              { label: 'Service role', value: role.mode === 'new' ? role.roleName : role.roleArn },
              { label: 'Knowledge base type', value: 'Knowledge base use vector store' },
              {
                label: 'Data source type',
                value: formatDataSourceType({ type: dataSource.type, s3Uri: null }),
              },
              {
                label: 'Tags',
                value: tags.map(({ key, value }) => `${key}=${value}`).join(', ') || EMPTY_VALUE,
              },
            ]}
          />
        </Container>
      </ReviewSection>
      <ReviewSection
        title="Step 2: Configure data source"
        onEdit={() => onEdit(VECTOR_KB_STEP.dataSource)}
      >
        <Container header={<Header variant="h2">Data source: {dataSource.name}</Header>}>
          <KeyValuePairs
            columns={3}
            items={[
              { label: 'Data source name', value: dataSource.name },
              ...(dataSource.type === 'S3' ? [{ label: 'S3 URI', value: dataSource.s3Uri }] : []),
              {
                label: 'KMS key for transient data storage',
                value: dataSource.usesOwnKey ? dataSource.kmsKeyArn : EMPTY_VALUE,
              },
              {
                label: 'Chunking strategy',
                value: formatChunking(toChunkingSettings(dataSource.chunking) ?? null),
              },
              { label: 'Parsing strategy', value: parserText(dataSource) },
              {
                label: 'Data deletion policy',
                value: formatDataDeletionPolicy(dataSource.dataDeletionPolicy),
              },
            ]}
          />
        </Container>
      </ReviewSection>
      <ReviewSection
        title="Step 3: Configure data storage and processing"
        onEdit={() => onEdit(VECTOR_KB_STEP.storage)}
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Embeddings model</Header>}>
            <KeyValuePairs
              columns={3}
              items={[
                {
                  label: 'Model',
                  value: values.embeddingModel
                    ? formatModelSelection(values.embeddingModel)
                    : EMPTY_VALUE,
                },
                { label: 'Embedding type', value: 'Float vector embeddings' },
                { label: 'Vector dimensions', value: values.dimension ?? EMPTY_VALUE },
              ]}
            />
          </Container>
          <Container header={<Header variant="h2">Vector store</Header>}>
            <KeyValuePairs columns={3} items={vectorStoreItems(values)} />
          </Container>
        </SpaceBetween>
      </ReviewSection>
    </SpaceBetween>
  );
}
