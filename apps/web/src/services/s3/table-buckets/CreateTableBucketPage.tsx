import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { DEFAULT_REGION } from '../../../config';
import { useNotifications } from '../../../shell/notifications';
import { formatRegion } from '../../../utils/format';
import { CreateTagsSection } from '../shared/CreateTagsSection';
import {
  DEFAULT_ENCRYPTION,
  encryptionError,
  EncryptionFields,
  KEY_ARN_ONLY_DESCRIPTION,
} from '../shared/EncryptionFields';
import { useTagDrafts } from '../shared/use-tag-drafts';
import { tableBucketPaths } from './table-buckets-paths';
import { useCreateTableBucket } from './table-buckets-queries';
import { STORAGE_CLASS_NAMES, tableBucketNameError } from './table-buckets-text';
import type { TableStorageClass } from './table-buckets-types';

export function CreateTableBucketPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createBucket = useCreateTableBucket();
  const [name, setName] = useState('');
  const [encryption, setEncryption] = useState(DEFAULT_ENCRYPTION);
  const [storageClass, setStorageClass] = useState<TableStorageClass>('STANDARD');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const tagDrafts = useTagDrafts(isSubmitted);
  const nameError = tableBucketNameError(name);
  const keyError = encryptionError(encryption);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (nameError || keyError || tagDrafts.hasErrors) return;
    createBucket.mutate(
      { name, encryption, storageClass, ...tagDrafts.optionalTagMap() },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully created table bucket "${name}"` });
          navigate(tableBucketPaths.bucket(name));
        },
      },
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="Table buckets store tables in namespaces, instead of objects in folders."
        >
          Create table bucket
        </Header>
      }
    >
      <form onSubmit={submit}>
        <Form
          errorText={createBucket.error?.message}
          actions={
            <FormActions
              submitLabel="Create table bucket"
              isSubmitting={createBucket.isPending}
              onCancel={() => navigate(tableBucketPaths.list)}
            />
          }
        >
          <SpaceBetween size="l">
            <Container header={<Header variant="h2">General configuration</Header>}>
              <SpaceBetween size="l">
                <FormField label="AWS Region">{formatRegion(DEFAULT_REGION)}</FormField>
                <FormField
                  label="Table bucket name"
                  constraintText="3 to 63 lowercase letters, numbers and hyphens. The name must be unique in this account and Region."
                  errorText={isSubmitted ? nameError : undefined}
                >
                  <Input value={name} onChange={({ detail }) => setName(detail.value)} />
                </FormField>
                <FormField
                  label="Default storage class"
                  description="The storage class of new tables."
                >
                  <RadioGroup
                    value={storageClass}
                    onChange={({ detail }) => setStorageClass(detail.value as TableStorageClass)}
                    items={Object.entries(STORAGE_CLASS_NAMES).map(([value, label]) => ({
                      value,
                      label,
                    }))}
                  />
                </FormField>
              </SpaceBetween>
            </Container>
            <Container
              header={
                <Header
                  variant="h2"
                  description="New tables of this bucket take these settings unless they have their own."
                >
                  Default encryption
                </Header>
              }
            >
              <EncryptionFields
                value={encryption}
                onChange={setEncryption}
                kmsKeyDescription={KEY_ARN_ONLY_DESCRIPTION}
                errorText={isSubmitted ? keyError : undefined}
              />
            </Container>
            <CreateTagsSection
              resourceLabel="table buckets"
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
