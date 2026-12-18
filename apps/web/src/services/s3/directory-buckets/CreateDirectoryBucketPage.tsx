import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { DEFAULT_REGION } from '../../../config';
import { useNotifications } from '../../../shell/notifications';
import { formatRegion } from '../../../utils/format';
import { BucketTypeTiles } from '../create-bucket/BucketTypeTiles';
import { CreateTagsSection } from '../shared/CreateTagsSection';
import { DEFAULT_ENCRYPTION, encryptionError, EncryptionFields } from '../shared/EncryptionFields';
import { useTagDrafts } from '../shared/use-tag-drafts';
import { baseNameError, directoryBucketSuffix } from './directory-bucket-name';
import { directoryBucketPaths } from './directory-buckets-paths';
import { useCreateDirectoryBucket } from './directory-buckets-queries';

/** The zones the emulator stores directory buckets in. */
const ZONE_OPTIONS = ['use1-az4', 'use1-az5', 'use1-az6'].map((zoneId) => ({
  value: zoneId,
  label: zoneId,
}));

export function CreateDirectoryBucketPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createBucket = useCreateDirectoryBucket();
  const [zoneId, setZoneId] = useState<string | null>(null);
  const [isRiskAcknowledged, setIsRiskAcknowledged] = useState(false);
  const [baseName, setBaseName] = useState('');
  const [encryption, setEncryption] = useState(DEFAULT_ENCRYPTION);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const tagDrafts = useTagDrafts(isSubmitted);

  const errors = {
    zone: zoneId ? undefined : 'Choose an Availability Zone.',
    acknowledgement: isRiskAcknowledged ? undefined : 'Acknowledge the data redundancy.',
    name: baseNameError(baseName),
    encryption: encryptionError(encryption),
  };
  const hasErrors = Object.values(errors).some(Boolean) || tagDrafts.hasErrors;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (hasErrors || !zoneId) return;
    createBucket.mutate(
      { baseName, availabilityZoneId: zoneId, encryption, ...tagDrafts.optionalTagMap() },
      {
        onSuccess: (bucket) => {
          notify({ type: 'success', content: `Successfully created bucket "${bucket.name}"` });
          navigate(directoryBucketPaths.list);
        },
      },
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Create bucket" />}
          description="Buckets are containers for data stored in S3."
        >
          Create bucket
        </Header>
      }
    >
      <form onSubmit={submit}>
        <Form
          errorText={createBucket.error?.message}
          actions={
            <FormActions
              submitLabel="Create bucket"
              isSubmitting={createBucket.isPending}
              onCancel={() => navigate(directoryBucketPaths.list)}
            />
          }
        >
          <SpaceBetween size="l">
            <Container header={<Header variant="h2">General configuration</Header>}>
              <SpaceBetween size="l">
                <FormField label="AWS Region">{formatRegion(DEFAULT_REGION)}</FormField>
                <BucketTypeTiles value="directory" />
                <FormField
                  label="Availability Zone"
                  description="The zone can't be changed after the bucket is created."
                  errorText={isSubmitted ? errors.zone : undefined}
                >
                  <Select
                    selectedOption={ZONE_OPTIONS.find(({ value }) => value === zoneId) ?? null}
                    options={ZONE_OPTIONS}
                    placeholder="Choose an Availability Zone"
                    onChange={({ detail }) => setZoneId(detail.selectedOption.value ?? null)}
                  />
                </FormField>
                <FormField
                  label="Data redundancy"
                  description="S3 Express One Zone stores data in a single Availability Zone."
                  errorText={isSubmitted ? errors.acknowledgement : undefined}
                >
                  <Checkbox
                    checked={isRiskAcknowledged}
                    onChange={({ detail }) => setIsRiskAcknowledged(detail.checked)}
                  >
                    I acknowledge that in the event of an Availability Zone outage, my data might be
                    unavailable or lost.
                  </Checkbox>
                </FormField>
                <FormField
                  label="Bucket base name"
                  description="S3 adds a suffix with the Availability Zone to the base name."
                  constraintText={
                    zoneId
                      ? `Bucket name: ${baseName || 'base-name'}${directoryBucketSuffix(zoneId)}`
                      : undefined
                  }
                  errorText={isSubmitted ? errors.name : undefined}
                >
                  <Input
                    value={baseName}
                    placeholder="base-name"
                    onChange={({ detail }) => setBaseName(detail.value)}
                  />
                </FormField>
              </SpaceBetween>
            </Container>
            <Container
              header={
                <Header
                  variant="h2"
                  description="Server-side encryption is automatically applied to new objects stored in this bucket."
                >
                  Default encryption
                </Header>
              }
            >
              <EncryptionFields
                value={encryption}
                onChange={setEncryption}
                errorText={isSubmitted ? errors.encryption : undefined}
              />
            </Container>
            <CreateTagsSection
              resourceLabel="buckets"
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
