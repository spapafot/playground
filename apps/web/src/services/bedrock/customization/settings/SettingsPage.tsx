import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { freshData } from '../../../../api/fresh-data';
import { InfoLink } from '../../../../components/InfoLink';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink, useFollowLink } from '../../../../components/RouterLink';
import { useDataRetention, useInvocationLogging } from '../customization-queries';
import { DataRetentionForm } from './DataRetentionForm';
import { InvocationLoggingForm } from './InvocationLoggingForm';

// Linked by path only, so this area does not import the IAM service
const IAM_POLICIES_PATH = '/iam/policies';

/** Console text; Playground has no Organizations, so "Service Control Policies" is not a link. */
function ModelPermissions() {
  const followLink = useFollowLink();
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <Button href={IAM_POLICIES_PATH} onFollow={followLink}>
              Manage IAM policies
            </Button>
          }
        >
          Model permissions - <i>new</i>
        </Header>
      }
    >
      <Box variant="p">
        This setting is configured at the account level. Access to all serverless models are enabled
        by default. You can manage model access permissions by creating{' '}
        <RouterLink href={IAM_POLICIES_PATH}>IAM policies</RouterLink> and Service Control Policies.
      </Box>
    </Container>
  );
}

function DataRetention() {
  const query = useDataRetention();
  const dataRetention = freshData(query);
  if (dataRetention) return <DataRetentionForm storedMode={dataRetention.mode} />;
  if (query.error) {
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel="data retention settings"
        onRetry={() => void query.refetch()}
      />
    );
  }
  return <LoadingState text="Loading data retention settings" />;
}

/** Settings, from 42-settings.html. "Data retention" is from the console's newer Settings page. */
export function SettingsPage() {
  const query = useInvocationLogging();
  const { error, refetch } = query;
  // Null while logging is off
  const config = freshData(query);
  const [saveCount, setSaveCount] = useState(0);

  function renderLogging() {
    if (config !== undefined) {
      return (
        <InvocationLoggingForm
          // A save starts the form again from what is stored
          key={saveCount}
          config={config}
          onSaved={() => setSaveCount((count) => count + 1)}
        />
      );
    }
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="model invocation logging settings"
          onRetry={() => void refetch()}
        />
      );
    }
    return <LoadingState text="Loading model invocation logging settings" />;
  }

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Settings" />}>
          Settings
        </Header>
      }
    >
      <SpaceBetween size="l">
        <ModelPermissions />
        {renderLogging()}
        <DataRetention />
      </SpaceBetween>
    </ContentLayout>
  );
}
