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
import { validateTags } from '../../../utils/tags';
import { s3Paths } from '../s3-paths';
import { useCreateBucket } from '../s3-queries';
import {
  BlockPublicAccessSection,
  DefaultEncryptionSection,
  ObjectOwnershipSection,
} from './AccessAndEncryptionSections';
import {
  type BucketDraft,
  copyBucketSettings,
  getBucketNameError,
  isBucketDraftValid,
  NEW_BUCKET,
  toCreateBucketInput,
} from './bucket-draft';
import { ViewBucketDetailsButton } from './CreatedBucketFlash';
import { AdvancedSettingsSection, TagsSection, VersioningSection } from './EditableSections';
import { GeneralConfigurationSection } from './GeneralConfigurationSection';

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
  const [draft, setDraft] = useState(NEW_BUCKET);
  const [isNameValidated, setIsNameValidated] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const apiError = createBucket.error;
  const apiNameError = apiError && isBucketNameError(apiError) ? apiError.message : null;
  const formError = apiError && !isBucketNameError(apiError) ? apiError.message : null;
  const nameRuleError = isNameValidated || showErrors ? getBucketNameError(draft) : null;

  function change(changes: Partial<BucketDraft>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  function changeName(changes: Pick<BucketDraft, 'name'> | Pick<BucketDraft, 'namespace'>): void {
    change(changes);
    // The API error describes the previous name, so it goes away with the first edit.
    createBucket.reset();
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setShowErrors(true);
    if (!isBucketDraftValid(draft)) return;
    const input = toCreateBucketInput(draft);
    createBucket.mutate(input, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully created bucket "${input.name}"`,
          action: <ViewBucketDetailsButton bucketName={input.name} />,
        });
        navigate(s3Paths.buckets);
      },
    });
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
              namespace={draft.namespace}
              onNamespaceChange={(namespace) => changeName({ namespace })}
              bucketName={draft.name}
              bucketNameError={nameRuleError ?? apiNameError}
              onBucketNameChange={(name) => changeName({ name })}
              onBucketNameBlur={() => setIsNameValidated(true)}
              onCopySettings={(properties, permissions) =>
                setDraft((current) => copyBucketSettings(current, properties, permissions))
              }
            />
            <ObjectOwnershipSection draft={draft} onChange={change} />
            <BlockPublicAccessSection draft={draft} onChange={change} showErrors={showErrors} />
            <VersioningSection
              isEnabled={draft.versioning || draft.objectLock}
              isLocked={draft.objectLock}
              onChange={(versioning) => change({ versioning })}
            />
            <TagsSection
              tags={draft.tags}
              tagErrors={showErrors ? validateTags(draft.tags) : []}
              onChange={(tags) => change({ tags })}
            />
            <DefaultEncryptionSection draft={draft} onChange={change} showErrors={showErrors} />
            <AdvancedSettingsSection
              isEnabled={draft.objectLock}
              onChange={(objectLock) => change({ objectLock })}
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
