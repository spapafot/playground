import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications } from '../../../shell/notifications';
import { toTagMap, validateTags, type TagDraft } from '../../../utils/tags';
import { s3Paths } from '../s3-paths';
import { useCreateBucket } from '../s3-queries';
import { validateBucketName } from './bucket-name-validation';
import { ViewBucketDetailsButton } from './CreatedBucketFlash';
import { AdvancedSettingsSection, TagsSection, VersioningSection } from './EditableSections';
import { GeneralConfigurationSection } from './GeneralConfigurationSection';
import {
  BlockPublicAccessSection,
  DefaultEncryptionSection,
  ObjectOwnershipSection,
} from './ReadOnlySections';

/** API errors about the name itself, which belong under the name field. */
const BUCKET_NAME_ERROR_CODES = new Set([
  'BucketAlreadyExists',
  'BucketAlreadyOwnedByYou',
  'InvalidBucketName',
]);

function isBucketNameError(error: ApiError): boolean {
  return BUCKET_NAME_ERROR_CODES.has(error.code);
}

export function CreateBucketPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createBucket = useCreateBucket();
  const [bucketName, setBucketName] = useState('');
  const [isNameValidated, setIsNameValidated] = useState(false);
  const [isVersioningEnabled, setIsVersioningEnabled] = useState(false);
  const [isObjectLockEnabled, setIsObjectLockEnabled] = useState(false);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [areTagsValidated, setAreTagsValidated] = useState(false);

  const apiError = createBucket.error;
  const apiNameError = apiError && isBucketNameError(apiError) ? apiError.message : null;
  const formError = apiError && !isBucketNameError(apiError) ? apiError.message : null;
  const nameRuleError = isNameValidated ? validateBucketName(bucketName) : null;
  const tagErrors = areTagsValidated ? validateTags(tags) : [];

  function changeBucketName(nextBucketName: string): void {
    setBucketName(nextBucketName);
    // The API error describes the previous name, so it goes away with the first edit.
    createBucket.reset();
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsNameValidated(true);
    setAreTagsValidated(true);
    const hasTagErrors = validateTags(tags).some((tagError) => tagError !== null);
    if (validateBucketName(bucketName) !== null || hasTagErrors) {
      return;
    }
    createBucket.mutate(
      {
        name: bucketName,
        // Object Lock works only in versioned buckets.
        versioning: isVersioningEnabled || isObjectLockEnabled,
        objectLock: isObjectLockEnabled,
        ...(tags.length > 0 ? { tags: toTagMap(tags) } : {}),
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully created bucket "${bucketName}"`,
            action: <ViewBucketDetailsButton bucketName={bucketName} />,
          });
          navigate(s3Paths.buckets);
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
      <form onSubmit={submit} noValidate>
        <Form
          errorText={formError}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" formAction="none" onClick={() => navigate(s3Paths.buckets)}>
                Cancel
              </Button>
              <Button variant="primary" loading={createBucket.isPending}>
                Create bucket
              </Button>
            </SpaceBetween>
          }
        >
          <SpaceBetween size="l">
            <GeneralConfigurationSection
              bucketName={bucketName}
              bucketNameError={nameRuleError ?? apiNameError}
              onBucketNameChange={changeBucketName}
              onBucketNameBlur={() => setIsNameValidated(true)}
            />
            <ObjectOwnershipSection />
            <BlockPublicAccessSection />
            <VersioningSection
              isEnabled={isVersioningEnabled || isObjectLockEnabled}
              isLocked={isObjectLockEnabled}
              onChange={setIsVersioningEnabled}
            />
            <TagsSection tags={tags} tagErrors={tagErrors} onChange={setTags} />
            <DefaultEncryptionSection />
            <AdvancedSettingsSection
              isEnabled={isObjectLockEnabled}
              onChange={setIsObjectLockEnabled}
            />
            <Alert type="info">
              After creating the bucket, you can upload files and folders to the bucket, and
              configure additional bucket settings.
            </Alert>
          </SpaceBetween>
        </Form>
      </form>
    </ContentLayout>
  );
}
