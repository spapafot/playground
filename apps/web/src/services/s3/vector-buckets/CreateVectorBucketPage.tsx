import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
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
import { vectorBucketPaths } from './vector-buckets-paths';
import { useCreateVectorBucket } from './vector-buckets-queries';
import { vectorBucketNameError } from './vector-text';

export function CreateVectorBucketPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createBucket = useCreateVectorBucket();
  const [name, setName] = useState('');
  const [encryption, setEncryption] = useState(DEFAULT_ENCRYPTION);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const tagDrafts = useTagDrafts(isSubmitted);
  const nameError = vectorBucketNameError(name);
  const keyError = encryptionError(encryption);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (nameError || keyError || tagDrafts.hasErrors) return;
    createBucket.mutate(
      { name, encryption, ...tagDrafts.optionalTagMap() },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully created vector bucket "${name}"` });
          navigate(vectorBucketPaths.bucket(name));
        },
      },
    );
  }

  return (
    <ContentLayout header={<Header variant="h1">Create vector bucket</Header>}>
      <form onSubmit={submit}>
        <Form
          errorText={createBucket.error?.message}
          actions={
            <FormActions
              submitLabel="Create vector bucket"
              isSubmitting={createBucket.isPending}
              onCancel={() => navigate(vectorBucketPaths.list)}
            />
          }
        >
          <SpaceBetween size="l">
            <Container header={<Header variant="h2">General configuration</Header>}>
              <SpaceBetween size="l">
                <FormField label="AWS Region">{formatRegion(DEFAULT_REGION)}</FormField>
                <FormField
                  label="Vector bucket name"
                  constraintText="3 to 63 lowercase letters, numbers and hyphens. The name must be unique in this account and Region."
                  errorText={isSubmitted ? nameError : undefined}
                >
                  <Input value={name} onChange={({ detail }) => setName(detail.value)} />
                </FormField>
              </SpaceBetween>
            </Container>
            <Container
              header={
                <Header
                  variant="h2"
                  description="The encryption of a vector bucket can't be changed after it is created."
                >
                  Encryption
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
              resourceLabel="vector buckets"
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
