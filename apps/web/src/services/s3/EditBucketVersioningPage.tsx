import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { freshData } from '../../api/fresh-data';
import { InfoLink } from '../../components/InfoLink';
import { LoadingState } from '../../components/LoadingState';
import { ResourceErrorAlert } from '../../components/ResourceErrorAlert';
import { useNotifications } from '../../shell/notifications';
import { BucketGuard } from './components/BucketGuard';
import { SettingsSection } from './components/SettingsSection';
import { MFA_DELETE_DESCRIPTION, VERSIONING_DESCRIPTION } from './properties/property-descriptions';
import { s3Paths } from './s3-paths';
import { useBucketProperties, usePutBucketVersioning } from './s3-queries';
import type { BucketVersioning } from './s3-types';
import { useBucketLocation } from './use-bucket-location';

type VersioningChoice = 'suspend' | 'enable';

const LOCKED_DESCRIPTION = "Bucket Versioning can't be suspended while Object Lock is enabled.";

const SUSPEND_DESCRIPTION =
  'This suspends the creation of object versions for all operations but preserves any ' +
  'existing object versions.';

function toChoice(versioning: BucketVersioning): VersioningChoice {
  return versioning.status === 'Enabled' ? 'enable' : 'suspend';
}

function EditBucketVersioningForm({ bucketName }: { bucketName: string }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const query = useBucketProperties(bucketName);
  const properties = freshData(query);
  const putVersioning = usePutBucketVersioning(bucketName);
  const [chosen, setChosen] = useState<VersioningChoice | null>(null);

  const propertiesPath = s3Paths.bucketTab(bucketName, 'properties');

  if (!properties && query.error) {
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel="bucket properties"
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (!properties) {
    return <LoadingState text="Loading Bucket Versioning" />;
  }

  const { versioning, objectLock } = properties;
  const isEditable = versioning.status === 'ok';
  // S3 keeps the versioning of an Object Lock bucket on for good
  const isLocked = objectLock.status === 'ok' && objectLock.value.enabled;

  function save(): void {
    if (versioning.status !== 'ok') {
      return;
    }
    // A bucket that was never versioned shows as suspended, and an untouched form keeps it so
    if (chosen === null || chosen === toChoice(versioning.value)) {
      navigate(propertiesPath);
      return;
    }
    putVersioning.mutate(chosen === 'enable', {
      onSuccess: () => {
        notify({ type: 'success', content: 'Successfully edited Bucket Versioning.' });
        navigate(propertiesPath);
      },
    });
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <Form
        errorText={putVersioning.error?.message}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" formAction="none" onClick={() => navigate(propertiesPath)}>
              Cancel
            </Button>
            <Button variant="primary" disabled={!isEditable} loading={putVersioning.isPending}>
              Save changes
            </Button>
          </SpaceBetween>
        }
      >
        <Container
          header={
            <Header variant="h2" description={VERSIONING_DESCRIPTION}>
              Bucket Versioning
            </Header>
          }
        >
          <SettingsSection section={versioning}>
            {(value) => (
              <SpaceBetween size="l">
                <FormField label="Bucket Versioning">
                  <RadioGroup
                    value={chosen ?? toChoice(value)}
                    onChange={({ detail }) => setChosen(detail.value as VersioningChoice)}
                    items={[
                      {
                        value: 'suspend',
                        label: 'Suspend',
                        description: isLocked ? LOCKED_DESCRIPTION : SUSPEND_DESCRIPTION,
                        disabled: isLocked,
                      },
                      { value: 'enable', label: 'Enable' },
                    ]}
                  />
                </FormField>
                <FormField
                  label="Multi-factor authentication (MFA) delete"
                  description={MFA_DELETE_DESCRIPTION}
                >
                  {value.mfaDelete}
                </FormField>
              </SpaceBetween>
            )}
          </SettingsSection>
        </Container>
      </Form>
    </form>
  );
}

export function EditBucketVersioningPage() {
  const { bucketName } = useBucketLocation();

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Bucket Versioning" />}>
          Edit Bucket Versioning
        </Header>
      }
    >
      <BucketGuard bucketName={bucketName}>
        {(bucket) => <EditBucketVersioningForm bucketName={bucket.name} />}
      </BucketGuard>
    </ContentLayout>
  );
}
