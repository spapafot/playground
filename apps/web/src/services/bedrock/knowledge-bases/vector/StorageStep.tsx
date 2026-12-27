import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../../components/InfoLink';
import { KmsKeyField } from '../../../../components/KmsKeyField';
import { ModelSelectField } from '../../components/ModelSelectField';
import { OpenSearchStoreFields } from './OpenSearchStoreFields';
import {
  dimensionsOf,
  isEmbeddingModel,
  type StorageErrors,
  storeTypeOf,
  type VectorKnowledgeBaseValues,
  type VectorStoreMethod,
  type VectorStoreType,
} from './vector-kb-form';
import {
  useVectorBucketOptions,
  useVectorIndexDimension,
  useVectorIndexOptions,
} from './vector-store-options';

const ADDITIONAL_CONFIGURATIONS = 'Additional configurations';
const S3_VECTORS_OPTION = {
  value: 'S3_VECTORS',
  label: 'Amazon S3 Vectors',
  description:
    'Select to store and index vector embeddings optimized for the cost-effective and durable storage of large, long-term vector data sets while maintaining sub-second query performance.',
};
const OPEN_SEARCH_OPTION = {
  value: 'OPENSEARCH_SERVERLESS',
  label: 'Amazon OpenSearch Serverless',
  description:
    'Select to keep the vector embeddings in the index of a vector search collection that you already have.',
};

interface StorageStepProps {
  values: VectorKnowledgeBaseValues;
  errors: StorageErrors | null;
  onChange: (changes: Partial<VectorKnowledgeBaseValues>) => void;
}

function EmbeddingsModelContainer({ values, errors, onChange }: StorageStepProps) {
  const dimensions = dimensionsOf(values.embeddingModel);
  const dimensionOptions = dimensions.map((dimension) => ({ value: String(dimension) }));
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Select an embeddings model to convert your data into an embedding. Your selection may limit vector stores and embedding types that are available."
        >
          Embeddings model
        </Header>
      }
      footer={
        values.embeddingModel && (
          <ExpandableSection
            variant="footer"
            defaultExpanded
            headerText={ADDITIONAL_CONFIGURATIONS}
          >
            <FormField
              label="Vector dimensions"
              description="Select the vector dimension size for your embeddings model to balance accuracy, cost, and latency. Higher dimensions improves overall accuracy and requires more vector storage."
            >
              <Select
                selectedOption={
                  dimensionOptions.find(({ value }) => value === String(values.dimension)) ?? null
                }
                options={dimensionOptions}
                onChange={({ detail }) =>
                  onChange({ dimension: Number(detail.selectedOption.value) })
                }
              />
            </FormField>
          </ExpandableSection>
        )
      }
    >
      <FormField errorText={errors?.embeddingModel}>
        <ModelSelectField
          value={values.embeddingModel}
          filterModel={isEmbeddingModel}
          onChange={(embeddingModel) =>
            onChange({ embeddingModel, dimension: dimensionsOf(embeddingModel).at(-1) ?? null })
          }
        />
      </FormField>
    </Container>
  );
}

function NewStoreKey({ values, errors, onChange }: StorageStepProps) {
  return (
    <SpaceBetween size="m">
      <Checkbox
        checked={values.usesStoreKey}
        description="By default, S3 Vectors automatically applies server-side encryption with Amazon S3 managed keys (SSE-S3) to new vectors stored in an Amazon S3 vector bucket. You can choose use server-side encryption with AWS Key Management Service (AWS KMS) keys (SSE-KMS) instead."
        onChange={({ detail }) => onChange({ usesStoreKey: detail.checked })}
      >
        Add AWS KMS key for your Amazon S3 vector bucket - <i>optional</i>
      </Checkbox>
      {values.usesStoreKey && (
        <KmsKeyField
          description="Choose a key or enter its ARN."
          value={values.storeKeyArn}
          errorText={errors?.storeKeyArn}
          onChange={(storeKeyArn) => onChange({ storeKeyArn })}
        />
      )}
    </SpaceBetween>
  );
}

function S3VectorsStoreFields({ values, errors, onChange }: StorageStepProps) {
  const buckets = useVectorBucketOptions();
  const indexes = useVectorIndexOptions(values.vectorBucketName);
  const { data: indexDimension } = useVectorIndexDimension(
    values.vectorBucketName,
    values.indexArn,
  );
  const bucketOptions = (buckets.data ?? []).map(({ name, arn }) => ({
    value: name,
    label: name,
    description: arn,
  }));
  const indexOptions = (indexes.data ?? []).map(({ name, arn }) => ({
    value: arn,
    label: name,
    description: arn,
  }));
  return (
    <SpaceBetween size="m">
      <FormField
        label="S3 vector bucket"
        description="The vector bucket that holds the vector index."
        errorText={errors?.vectorBucketName}
      >
        <Select
          placeholder="Choose a vector bucket"
          selectedOption={
            bucketOptions.find(({ value }) => value === values.vectorBucketName) ?? null
          }
          options={bucketOptions}
          filteringType="auto"
          statusType={buckets.isPending ? 'loading' : buckets.isError ? 'error' : 'finished'}
          loadingText="Loading vector buckets"
          errorText={buckets.error?.message}
          empty="No vector buckets"
          onChange={({ detail }) =>
            onChange({ vectorBucketName: detail.selectedOption.value ?? null, indexArn: null })
          }
        />
      </FormField>
      <FormField
        label="S3 vector index"
        description="Its dimension must match the vector dimensions of the embeddings model. Bedrock stores and updates your embeddings in it."
        constraintText={indexDimension ? `Dimension of the index: ${indexDimension}` : undefined}
        errorText={errors?.indexArn}
      >
        <Select
          placeholder="Choose a vector index"
          disabled={values.vectorBucketName === null}
          selectedOption={indexOptions.find(({ value }) => value === values.indexArn) ?? null}
          options={indexOptions}
          filteringType="auto"
          statusType={indexes.isFetching ? 'loading' : indexes.isError ? 'error' : 'finished'}
          loadingText="Loading vector indexes"
          errorText={indexes.error?.message}
          empty="No vector indexes"
          onChange={({ detail }) => onChange({ indexArn: detail.selectedOption.value ?? null })}
        />
      </FormField>
    </SpaceBetween>
  );
}

export function StorageStep(props: StorageStepProps) {
  const { values, onChange } = props;
  const usesExistingStore = values.storeMethod === 'EXISTING';
  const storeType = storeTypeOf(values);
  return (
    <SpaceBetween size="l">
      <EmbeddingsModelContainer {...props} />
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Vector store" />}
            description="Let Amazon create a vector store on your behalf or select a previously created store to allow Bedrock to store, update and manage embeddings. You will be billed directly from the vector store provider."
          >
            Vector store
          </Header>
        }
        footer={
          values.storeMethod === 'QUICK_CREATE' && (
            <ExpandableSection
              variant="footer"
              defaultExpanded
              headerText={ADDITIONAL_CONFIGURATIONS}
            >
              <NewStoreKey {...props} />
            </ExpandableSection>
          )
        }
      >
        <SpaceBetween size="l">
          <FormField stretch label="Vector store creation method">
            <Tiles
              columns={2}
              value={values.storeMethod}
              items={[
                {
                  value: 'QUICK_CREATE',
                  label: (
                    <>
                      Quick create a new vector store - <i>Recommended</i>
                    </>
                  ),
                  description:
                    'A vector store will be created on your behalf in this AWS account during Knowledge Base creation.',
                },
                {
                  value: 'EXISTING',
                  label: 'Use an existing vector store',
                  description:
                    'Connect to an existing vector store to store, update, and manage embeddings.',
                },
              ]}
              onChange={({ detail }) =>
                onChange({ storeMethod: detail.value as VectorStoreMethod })
              }
            />
          </FormField>
          <FormField
            stretch
            label="Vector store type"
            info={<InfoLink topic="Vector store type" />}
            description="A vector store holds the vector embeddings representation of your data. This choice cannot be changed later. Not all vector stores support binary vector embeddings."
            constraintText={
              usesExistingStore
                ? undefined
                : 'For Amazon OpenSearch Serverless, choose "Use an existing vector store".'
            }
          >
            <Select
              selectedOption={
                storeType === 'OPENSEARCH_SERVERLESS' ? OPEN_SEARCH_OPTION : S3_VECTORS_OPTION
              }
              options={
                usesExistingStore ? [S3_VECTORS_OPTION, OPEN_SEARCH_OPTION] : [S3_VECTORS_OPTION]
              }
              triggerVariant="option"
              onChange={({ detail }) => {
                // A new store has one type, so a choice there must not change the one kept below
                if (!usesExistingStore) return;
                onChange({ existingStoreType: detail.selectedOption.value as VectorStoreType });
              }}
            />
          </FormField>
          {usesExistingStore && storeType === 'S3_VECTORS' && <S3VectorsStoreFields {...props} />}
          {storeType === 'OPENSEARCH_SERVERLESS' && (
            <OpenSearchStoreFields
              store={values.openSearchStore}
              errors={props.errors?.openSearchStore}
              role={values.role}
              dimension={values.dimension}
              onChange={(openSearchStore) => onChange({ openSearchStore })}
            />
          )}
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
