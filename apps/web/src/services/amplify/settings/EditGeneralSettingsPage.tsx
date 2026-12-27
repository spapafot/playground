import { Alert, Button, Divider, Text, TextField } from '@aws-amplify/ui-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { amplifyPaths } from '../amplify-paths';
import { AppPage, useAppIdParam, type AppPageContentProps } from '../hosting/AppPage';
import { PageHeading, useAmplifyToast } from '../ui';
import { appNameError } from './settings-format';
import { useUpdateAppSettings } from './settings-queries';

/** Edit general settings (capture 13): the app name, with links to the role and repo pages. */
export function EditGeneralSettingsPage() {
  const appId = useAppIdParam();
  return (
    <AppPage
      crumbs={[
        { text: 'App settings: General settings', href: amplifyPaths.generalSettings(appId) },
        { text: 'Edit general settings' },
      ]}
      content={EditGeneralSettings}
    />
  );
}

function EditGeneralSettings({ app }: AppPageContentProps) {
  const navigate = useNavigate();
  const toast = useAmplifyToast();
  const update = useUpdateAppSettings(app.appId);
  const [name, setName] = useState(app.name);
  const [showErrors, setShowErrors] = useState(false);
  const error = showErrors ? appNameError(name) : undefined;

  function save(): void {
    setShowErrors(true);
    if (appNameError(name)) {
      return;
    }
    update.mutate(
      { name: name.trim() },
      {
        onSuccess: (updated) => {
          toast.show({ type: 'success', message: `Successfully updated ${updated.name}.` });
          void navigate(amplifyPaths.generalSettings(app.appId));
        },
      },
    );
  }

  return (
    <div className="pg-amh-stack">
      <PageHeading title="Edit general settings" />
      <div className="pg-amh-stack pg-amh-stack--medium">
        <TextField
          label="App name"
          name="name"
          value={name}
          hasError={error !== undefined}
          errorMessage={error}
          onChange={(event) => setName(event.target.value)}
        />
        <div>
          <Text variation="secondary">Looking for Service role settings?</Text>
          <Link className="amplify-link" to={amplifyPaths.serviceRole(app.appId)}>
            Edit Service role
          </Link>
        </div>
        <div>
          <Text variation="secondary">Looking for branch or repo settings?</Text>
          <Link className="amplify-link" to={amplifyPaths.repositorySettings(app.appId)}>
            Edit repository settings
          </Link>
        </div>
        {update.isError && (
          <Alert variation="error" heading="Failed to update the app">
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
      </div>
    </div>
  );
}
