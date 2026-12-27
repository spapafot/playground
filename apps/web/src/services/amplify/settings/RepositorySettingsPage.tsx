import { Alert, Button, Divider, TextField } from '@aws-amplify/ui-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { amplifyPaths } from '../amplify-paths';
import type { AmplifyApp } from '../amplify-types';
import { AppPage, useAppIdParam, type AppPageContentProps } from '../hosting/AppPage';
import { PageHeading, useAmplifyToast } from '../ui';
import { repositoryError } from './settings-format';
import { useUpdateAppSettings } from './settings-queries';

/** The repository settings page (built without a capture). */
export function RepositorySettingsPage() {
  const appId = useAppIdParam();
  return (
    <AppPage
      crumbs={[
        { text: 'App settings: General settings', href: amplifyPaths.generalSettings(appId) },
        { text: 'Repository settings' },
      ]}
      content={RepositorySettings}
    />
  );
}

function RepositorySettings({ app }: AppPageContentProps) {
  return (
    <div className="pg-amh-stack">
      <PageHeading title="Repository settings" />
      {app.repository ? (
        <RepositoryForm app={app} repository={app.repository} />
      ) : (
        <ManualApp appId={app.appId} />
      )}
    </div>
  );
}

function ManualApp({ appId }: { appId: string }) {
  const navigate = useNavigate();
  return (
    <>
      <Alert variation="info">This app was deployed without Git and has no repository.</Alert>
      <div className="pg-amh-actions pg-amh-actions--start">
        <Button onClick={() => void navigate(amplifyPaths.generalSettings(appId))}>Back</Button>
      </div>
    </>
  );
}

function RepositoryForm({ app, repository }: { app: AmplifyApp; repository: string }) {
  const navigate = useNavigate();
  const toast = useAmplifyToast();
  const update = useUpdateAppSettings(app.appId);
  const [url, setUrl] = useState(repository);
  const [showErrors, setShowErrors] = useState(false);
  const error = showErrors ? repositoryError(url) : undefined;

  function save(): void {
    setShowErrors(true);
    if (repositoryError(url)) {
      return;
    }
    update.mutate(
      { repository: url.trim() },
      {
        onSuccess: (updated) => {
          toast.show({ type: 'success', message: `Successfully updated ${updated.name}.` });
          void navigate(amplifyPaths.generalSettings(app.appId));
        },
      },
    );
  }

  return (
    <>
      <TextField
        label="Repository URL"
        type="url"
        value={url}
        hasError={error !== undefined}
        errorMessage={error}
        onChange={(event) => setUrl(event.target.value)}
      />
      {update.isError && (
        <Alert variation="error" heading="Failed to update the repository">
          {update.error.message}
        </Alert>
      )}
      <div className="pg-amh-form-footer">
        <Divider />
        <div className="pg-amh-actions">
          <Button onClick={() => void navigate(amplifyPaths.generalSettings(app.appId))}>
            Cancel
          </Button>
          <DoubleClickGuard>
            <Button variation="primary" isLoading={update.isPending} onClick={save}>
              Save
            </Button>
          </DoubleClickGuard>
        </div>
      </div>
    </>
  );
}
