import { Alert, Button, Divider, SelectField } from '@aws-amplify/ui-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { amplifyPaths } from '../amplify-paths';
import { AppPage, useAppIdParam, type AppPageContentProps } from '../hosting/AppPage';
import { ErrorState, PageHeading, useAmplifyToast } from '../ui';
import { useRoleOptions, useUpdateAppSettings } from './settings-queries';

const NO_ROLE = '';

function roleNameOf(arn: string): string {
  return arn.slice(arn.lastIndexOf('/') + 1);
}

/** The service role page (built without a capture): a role from Playground's IAM module. */
export function ServiceRolePage() {
  const appId = useAppIdParam();
  return (
    <AppPage
      crumbs={[
        { text: 'App settings: General settings', href: amplifyPaths.generalSettings(appId) },
        { text: 'Edit service role' },
      ]}
      content={ServiceRoleForm}
    />
  );
}

function ServiceRoleForm({ app }: AppPageContentProps) {
  const navigate = useNavigate();
  const toast = useAmplifyToast();
  const roles = useRoleOptions();
  const update = useUpdateAppSettings(app.appId);
  const current = app.iamServiceRoleArn ?? NO_ROLE;
  const [roleArn, setRoleArn] = useState(current);
  const roleList = roles.data ?? [];
  // A role that no longer exists in IAM stays choosable, so saving does not drop it by accident.
  const options =
    current !== NO_ROLE && !roleList.some((role) => role.arn === current)
      ? [{ roleName: roleNameOf(current), arn: current }, ...roleList]
      : roleList;

  function save(): void {
    update.mutate(
      { iamServiceRoleArn: roleArn === NO_ROLE ? null : roleArn },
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
      <PageHeading
        title="Edit service role"
        description="The IAM role Amplify uses to access other services for this app."
      />
      {roles.isError ? (
        <ErrorState
          heading="Failed to load IAM roles"
          error={roles.error}
          onRetry={() => void roles.refetch()}
        />
      ) : (
        <SelectField
          label="Service role"
          value={roleArn}
          isDisabled={roles.isPending}
          descriptiveText={roles.isPending ? 'Loading roles' : undefined}
          onChange={(event) => setRoleArn(event.target.value)}
        >
          <option value={NO_ROLE}>No service role</option>
          {options.map((role) => (
            <option key={role.arn} value={role.arn}>
              {role.roleName}
            </option>
          ))}
        </SelectField>
      )}
      {update.isError && (
        <Alert variation="error" heading="Failed to update the service role">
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
            <Button
              variation="primary"
              isDisabled={roles.isPending || roles.isError}
              isLoading={update.isPending}
              onClick={save}
            >
              Save
            </Button>
          </DoubleClickGuard>
        </div>
      </div>
    </div>
  );
}
