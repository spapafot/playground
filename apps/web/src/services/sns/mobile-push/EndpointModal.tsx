import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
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
  const reportError = useReportError();
  const createEndpoint = useCreatePlatformEndpoint(applicationArn);
  const updateEndpoint = useUpdatePlatformEndpoint(applicationArn, endpoint?.arn ?? '');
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
      onError: (error: Parameters<typeof reportError>[0]) =>
        reportError(error, `Failed to ${endpoint ? 'save' : 'create'} application endpoint`),
    };
    if (endpoint) updateEndpoint.mutate({ ...input, enabled: isEnabled }, callbacks);
    else createEndpoint.mutate(input, callbacks);
  }

  return (
    <Modal
      visible
      header={title}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={createEndpoint.isPending || updateEndpoint.isPending}
              onClick={save}
            >
              {endpoint ? 'Save changes' : 'Create application endpoint'}
            </Button>
          </SpaceBetween>
        </Box>
      }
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
    </Modal>
  );
}
