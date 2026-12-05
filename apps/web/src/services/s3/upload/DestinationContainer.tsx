import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { SettingsSection } from '../components/SettingsSection';
import { buildS3Uri, formatEncryptionType } from '../s3-format';
import { s3Paths } from '../s3-paths';
import { useBucketProperties } from '../s3-queries';
import type { VersioningStatus } from '../s3-types';

const DETAIL_COLUMNS = 3;
const DETAILS_DESCRIPTION =
  'Bucket settings that impact new objects stored in the specified destination.';

function VersioningIndicator({ status }: { status: VersioningStatus }) {
  return (
    <StatusIndicator type={status === 'Enabled' ? 'success' : 'stopped'}>{status}</StatusIndicator>
  );
}

function DestinationDetails({ bucketName }: { bucketName: string }) {
  const { data: properties, error, isPending, refetch } = useBucketProperties(bucketName);

  if (isPending) {
    return <LoadingState text="Loading bucket settings" />;
  }
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="bucket settings"
        onRetry={() => void refetch()}
      />
    );
  }
  return (
    <KeyValuePairs
      columns={DETAIL_COLUMNS}
      items={[
        {
          label: 'Bucket Versioning',
          value: (
            <SettingsSection section={properties.versioning}>
              {(versioning) => <VersioningIndicator status={versioning.status} />}
            </SettingsSection>
          ),
        },
        {
          label: 'Default encryption type',
          value: (
            <SettingsSection section={properties.encryption}>
              {(encryption) => formatEncryptionType(encryption?.type)}
            </SettingsSection>
          ),
        },
        {
          label: 'Object Lock',
          value: (
            <SettingsSection section={properties.objectLock}>
              {(objectLock) => (objectLock.enabled ? 'Enabled' : 'Disabled')}
            </SettingsSection>
          ),
        },
      ]}
    />
  );
}

/** Link to the folder that receives the upload, in the console's s3:// notation. */
export function DestinationLink({ bucketName, prefix }: DestinationContainerProps) {
  return (
    <RouterLink href={s3Paths.folder(bucketName, prefix)}>
      {buildS3Uri(bucketName, prefix)}
    </RouterLink>
  );
}

interface DestinationContainerProps {
  bucketName: string;
  prefix: string;
}

export function DestinationContainer({ bucketName, prefix }: DestinationContainerProps) {
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="the upload destination" />}>
          Destination
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField label="Destination">
          <DestinationLink bucketName={bucketName} prefix={prefix} />
        </FormField>
        <ExpandableSection headerText="Destination details" headerDescription={DETAILS_DESCRIPTION}>
          <DestinationDetails bucketName={bucketName} />
        </ExpandableSection>
      </SpaceBetween>
    </Container>
  );
}
