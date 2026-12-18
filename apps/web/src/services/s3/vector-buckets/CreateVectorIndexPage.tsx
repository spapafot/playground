import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { NotFoundState } from '../../../components/NotFoundState';
import { useNotifications } from '../../../shell/notifications';
import { CreateTagsSection } from '../shared/CreateTagsSection';
import { DEFAULT_ENCRYPTION, encryptionError, EncryptionFields } from '../shared/EncryptionFields';
import { useTagDrafts } from '../shared/use-tag-drafts';
import { wholeNumberError } from '../shared/whole-number';
import { vectorBucketPaths } from './vector-buckets-paths';
import { textSearchFieldErrors } from './text-search-fields';
import { TextSearchFieldsEditor } from './TextSearchFieldsEditor';
import { useCreateVectorIndex, useVectorBucket } from './vector-buckets-queries';
import type { DistanceMetric, TextSearchFieldInput } from './vector-buckets-types';
import { vectorIndexNameError } from './vector-text';

const DIMENSION_RANGE = { min: 1, max: 4096 };

function splitKeys(text: string): string[] {
  return text
    .split(',')
    .map((key) => key.trim())
    .filter(Boolean);
}

export function CreateVectorIndexPage() {
  const { bucket: bucketName = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  // Only to say so when the bucket is missing, instead of offering a form that can't succeed
  const bucket = useVectorBucket(bucketName);
  const createIndex = useCreateVectorIndex(bucketName);
  const [name, setName] = useState('');
  const [dimension, setDimension] = useState('');
  const [distanceMetric, setDistanceMetric] = useState<DistanceMetric>('cosine');
  const [nonFilterableKeys, setNonFilterableKeys] = useState('');
  const [textSearchFields, setTextSearchFields] = useState<TextSearchFieldInput[]>([]);
  const [hasOwnEncryption, setHasOwnEncryption] = useState(false);
  const [encryption, setEncryption] = useState(DEFAULT_ENCRYPTION);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const tagDrafts = useTagDrafts(isSubmitted);
  const nameError = vectorIndexNameError(name);
  const dimensionError = wholeNumberError(dimension, DIMENSION_RANGE);
  const keyError = hasOwnEncryption ? encryptionError(encryption, true) : undefined;
  const fieldErrors = textSearchFieldErrors(textSearchFields);
  const hasFieldErrors = fieldErrors.some(Boolean);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (nameError || dimensionError || keyError || hasFieldErrors || tagDrafts.hasErrors) return;
    createIndex.mutate(
      {
        name,
        dimension: Number(dimension),
        distanceMetric,
        nonFilterableMetadataKeys: splitKeys(nonFilterableKeys),
        textSearchFields: textSearchFields.map((field) => ({
          ...field,
          metadataKey: field.metadataKey.trim(),
        })),
        ...(hasOwnEncryption ? { encryption } : {}),
        ...tagDrafts.optionalTagMap(),
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully created vector index "${name}"` });
          navigate(vectorBucketPaths.index({ bucketName, indexName: name }));
        },
      },
    );
  }

  if (isNotFound(bucket.error)) {
    return (
      <ContentLayout header={<Header variant="h1">Create vector index</Header>}>
        <NotFoundState
          title="Vector bucket not found"
          message={`The vector bucket "${bucketName}" does not exist in the emulator.`}
          backHref={vectorBucketPaths.list}
          backText="View all vector buckets"
        />
      </ContentLayout>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="Only the tags of a vector index can be changed after it is created."
        >
          Create vector index
        </Header>
      }
    >
      <form onSubmit={submit}>
        <Form
          errorText={createIndex.error?.message}
          actions={
            <FormActions
              submitLabel="Create vector index"
              isSubmitting={createIndex.isPending}
              onCancel={() => navigate(vectorBucketPaths.bucket(bucketName))}
            />
          }
        >
          <SpaceBetween size="l">
            <Container header={<Header variant="h2">General configuration</Header>}>
              <SpaceBetween size="l">
                <FormField
                  label="Vector index name"
                  constraintText="3 to 63 lowercase letters, numbers, hyphens and dots."
                  errorText={isSubmitted ? nameError : undefined}
                >
                  <Input value={name} onChange={({ detail }) => setName(detail.value)} />
                </FormField>
                <FormField
                  label="Dimension"
                  description="The number of values in each vector. Take it from your embedding model."
                  constraintText="1 to 4096"
                  errorText={isSubmitted ? dimensionError : undefined}
                >
                  <Input
                    type="number"
                    inputMode="numeric"
                    value={dimension}
                    onChange={({ detail }) => setDimension(detail.value)}
                  />
                </FormField>
                <FormField
                  label="Distance metric"
                  description="How the index measures similarity. Take it from your embedding model."
                >
                  <RadioGroup
                    value={distanceMetric}
                    onChange={({ detail }) => setDistanceMetric(detail.value as DistanceMetric)}
                    items={[
                      {
                        value: 'cosine',
                        label: 'Cosine',
                        description: 'Compares the direction of the vectors.',
                      },
                      {
                        value: 'euclidean',
                        label: 'Euclidean',
                        description: 'Compares the direction and the length of the vectors.',
                      },
                    ]}
                  />
                </FormField>
                <FormField
                  label={
                    <>
                      Non-filterable metadata keys - <i>optional</i>
                    </>
                  }
                  description="Query filters can't use these keys. Separate them with commas."
                >
                  <Input
                    value={nonFilterableKeys}
                    onChange={({ detail }) => setNonFilterableKeys(detail.value)}
                  />
                </FormField>
              </SpaceBetween>
            </Container>
            <Container
              header={
                <Header
                  variant="h2"
                  description="Full-text and hybrid queries search the string values of these metadata keys. You can add and remove fields later, but not change their language."
                >
                  Full-text search - <i>optional</i>
                </Header>
              }
            >
              <TextSearchFieldsEditor
                fields={textSearchFields}
                errors={isSubmitted ? fieldErrors : []}
                onChange={setTextSearchFields}
              />
            </Container>
            <Container header={<Header variant="h2">Encryption</Header>}>
              <SpaceBetween size="l">
                <Checkbox
                  checked={hasOwnEncryption}
                  onChange={({ detail }) => setHasOwnEncryption(detail.checked)}
                  description="Otherwise the index takes the encryption of the vector bucket."
                >
                  Specify the encryption of this index
                </Checkbox>
                {hasOwnEncryption && (
                  <EncryptionFields
                    value={encryption}
                    onChange={setEncryption}
                    isKeyArnOnly
                    errorText={isSubmitted ? keyError : undefined}
                  />
                )}
              </SpaceBetween>
            </Container>
            <CreateTagsSection
              resourceLabel="vector indexes"
              tags={tagDrafts.tags}
              keyErrors={tagDrafts.shownErrors}
              onChange={tagDrafts.setTags}
            />
          </SpaceBetween>
        </Form>
      </form>
    </ContentLayout>
  );
}
