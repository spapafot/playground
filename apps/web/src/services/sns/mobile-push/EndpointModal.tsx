import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { changedFields } from '../../../utils/changed-fields';
import { useCreatePlatformEndpoint, useUpdatePlatformEndpoint } from './mobile-push-queries';
import type { PlatformEndpoint } from './mobile-push-types';

const MAX_USER_DATA_LENGTH = 2048;

interface EndpointModalProps {
  applicationArn: string;
  /** The endpoint to edit; left out to create one. */
  endpoint?: PlatformEndpoint;
  onDismiss: () => void;
}

/** Create or edit an application endpoint. Built without a capture. */
export function EndpointModal({ applicationArn, endpoint, onDismiss }: EndpointModalProps) {
  const { notify } = useNotifications();
  const createEndpoint = useCreatePlatformEndpoint(applicationArn);
  const updateEndpoint = useUpdatePlatformEndpoint(applicationArn, endpoint?.arn ?? '');
  // A later refetch must not make a change from elsewhere look like the user's own
  const [openedEndpoint] = useState(endpoint);
  const [token, setToken] = useState(endpoint?.token ?? '');
  const [userData, setUserData] = useState(endpoint?.userData ?? '');
  const [isEnabled, setIsEnabled] = useState(endpoint?.enabled ?? true);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const title = endpoint ? 'Edit application endpoint' : 'Create application endpoint';
  const tokenError = token.trim() === '' ? 'Enter a device token.' : null;
  const userDataError =
    userData.length > MAX_USER_DATA_LENGTH ? `Up to ${MAX_USER_DATA_LENGTH} characters.` : null;

  function save(): void {
    setHasSubmitted(true);
    if (tokenError || userDataError) return;
    const input = { token: token.trim(), userData };
    const callbacks = {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Application endpoint ${endpoint ? 'updated' : 'created'} successfully.`,
        });
        onDismiss();
      },
    };
    if (!openedEndpoint) {
      createEndpoint.mutate(input, callbacks);
      return;
    }
    const changes = changedFields(
      {
        token: openedEndpoint.token,
        userData: openedEndpoint.userData,
        enabled: openedEndpoint.enabled,
      },
      { ...input, enabled: isEnabled },
    );
    if (Object.keys(changes).length === 0) onDismiss();
    else updateEndpoint.mutate(changes, callbacks);
  }

  return (
    <FormModal
      header={title}
      saveLabel={endpoint ? 'Save changes' : 'Create application endpoint'}
      saving={createEndpoint.isPending || updateEndpoint.isPending}
      error={dialogFailure(
        createEndpoint.error ?? updateEndpoint.error,
        `Failed to ${endpoint ? 'save' : 'create'} application endpoint`,
      )}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField
          label="Device token"
          description="The token the push notification service gave the app on the device."
          errorText={hasSubmitted ? tokenError : null}
        >
          <Input value={token} onChange={({ detail }) => setToken(detail.value)} />
        </FormField>
        <FormField
          label="User data - optional"
          description="Any text to associate with the endpoint. Amazon SNS does not use it."
          errorText={userDataError}
        >
          <Textarea value={userData} onChange={({ detail }) => setUserData(detail.value)} />
        </FormField>
        {endpoint && (
          <Checkbox checked={isEnabled} onChange={({ detail }) => setIsEnabled(detail.checked)}>
            Enabled
          </Checkbox>
        )}
      </SpaceBetween>
    </FormModal>
  );
}
