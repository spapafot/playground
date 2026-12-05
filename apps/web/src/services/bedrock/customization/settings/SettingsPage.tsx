import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../components/InfoLink';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink, useFollowLink } from '../../../../components/RouterLink';
import { useInvocationLogging } from '../customization-queries';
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

/** Settings, from 42-settings.html. */
export function SettingsPage() {
  const { data: config, error, isPending, refetch } = useInvocationLogging();

  function renderLogging() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="model invocation logging settings"
          onRetry={() => void refetch()}
        />
      );
    }
    if (isPending) return <LoadingState text="Loading model invocation logging settings" />;
    // A new saved configuration starts the form again from it
    return <InvocationLoggingForm key={JSON.stringify(config)} config={config ?? null} />;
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
      </SpaceBetween>
    </ContentLayout>
  );
}
