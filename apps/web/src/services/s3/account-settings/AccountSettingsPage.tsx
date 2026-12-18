import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import { useNavigate } from 'react-router-dom';

import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { PublicAccessBlockFields } from '../shared/PublicAccessBlockFields';
import { accountSettingsPaths } from './account-settings-paths';
import { useAccountSettings } from './account-settings-queries';

export function AccountSettingsPage() {
  const navigate = useNavigate();
  const { data: settings, error, isPending, refetch } = useAccountSettings();

  return (
    <ContentLayout header={<Header variant="h1">Account and organization settings</Header>}>
      {isPending && <LoadingState text="Loading account settings" />}
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="account settings"
          onRetry={() => void refetch()}
        />
      )}
      {settings && (
        <Container
          header={
            <Header
              variant="h2"
              description="Public access is granted to buckets and objects through access control lists (ACLs), bucket policies, access point policies, or all. These settings apply to every current and future bucket and access point of the account."
              actions={
                <Button onClick={() => navigate(accountSettingsPaths.editPublicAccess)}>
                  Edit
                </Button>
              }
            >
              Block Public Access settings for this account
            </Header>
          }
        >
          <PublicAccessBlockFields value={settings.publicAccessBlock} />
        </Container>
      )}
    </ContentLayout>
  );
}
