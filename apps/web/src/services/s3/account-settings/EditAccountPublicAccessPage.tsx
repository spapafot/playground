import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications } from '../../../shell/notifications';
import type { PublicAccessBlock } from '../s3-types';
import { PublicAccessBlockFields } from '../shared/PublicAccessBlockFields';
import { accountSettingsPaths } from './account-settings-paths';
import { useAccountSettings, usePutAccountPublicAccessBlock } from './account-settings-queries';

function EditPublicAccessForm({ initialSettings }: { initialSettings: PublicAccessBlock }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const putSettings = usePutAccountPublicAccessBlock();
  const [settings, setSettings] = useState(initialSettings);
  const [isConfirming, setIsConfirming] = useState(false);

  function save(): void {
    putSettings.mutate(settings, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: 'Successfully edited Block Public Access settings for this account.',
        });
        navigate(accountSettingsPaths.overview);
      },
      onSettled: () => setIsConfirming(false),
    });
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setIsConfirming(true);
      }}
    >
      <Form
        errorText={putSettings.error?.message}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={putSettings.isPending}
            onCancel={() => navigate(accountSettingsPaths.overview)}
          />
        }
      >
        <Container
          header={
            <Header
              variant="h2"
              description="These settings apply account-wide for all current and future buckets and access points."
            >
              Block Public Access settings for this account
            </Header>
          }
        >
          <PublicAccessBlockFields value={settings} onChange={setSettings} />
        </Container>
      </Form>
      {isConfirming && (
        <TypedConfirmationModal
          visible
          title="Edit Block Public Access settings for this account"
          confirmationText="confirm"
          fieldLabel="To confirm the settings, enter confirm in the field."
          confirmLabel="Confirm"
          loading={putSettings.isPending}
          onConfirm={save}
          onDismiss={() => setIsConfirming(false)}
        >
          Updating the Block Public Access settings for this account affects all current and future
          buckets and access points within the account.
        </TypedConfirmationModal>
      )}
    </form>
  );
}

export function EditAccountPublicAccessPage() {
  const { data: settings, error, isPending, refetch } = useAccountSettings();

  return (
    <ContentLayout
      header={<Header variant="h1">Edit Block Public Access settings for this account</Header>}
    >
      {isPending && <LoadingState text="Loading account settings" />}
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="account settings"
          onRetry={() => void refetch()}
        />
      )}
      {settings && <EditPublicAccessForm initialSettings={settings.publicAccessBlock} />}
    </ContentLayout>
  );
}
