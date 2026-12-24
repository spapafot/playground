import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Spinner from '@cloudscape-design/components/spinner';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import { instancesApi } from '../instances-api';
import { useInstanceUserData, useUpdateInstance } from '../instances-queries';
import type { InstanceSummary, InstanceUserData } from '../instances-types';
import { InstanceSettingModal } from './InstanceSettingModal';

interface EditUserDataModalProps {
  instance: InstanceSummary;
  onDismiss: () => void;
}

const TEXTAREA_ROWS = 10;
// EC2 accepts 16 KB of user data before encoding
const MAX_USER_DATA_LENGTH = 16 * 1024;

function UserDataForm({
  instance,
  current,
  onDismiss,
}: EditUserDataModalProps & { current: InstanceUserData }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [loaded] = useState(current);
  const [userData, setUserData] = useState(loaded.userData);
  const update = useUpdateInstance((text: string) =>
    instancesApi.setUserData(instance.instanceId, text, loaded),
  );
  const tooLong = userData.length > MAX_USER_DATA_LENGTH;
  // For binary user data, an unchanged and empty text would delete what the user cannot see here
  const isChanged = userData !== loaded.userData;

  function submit(): void {
    update.mutate(userData, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully updated user data for ${instance.instanceId}`,
        });
        onDismiss();
      },
      onError: (error) => reportError(error, 'Failed to update user data'),
    });
  }

  return (
    <InstanceSettingModal
      header="Edit user data"
      instanceId={instance.instanceId}
      size="large"
      submitDisabled={tooLong || !isChanged}
      loading={update.isPending}
      onSubmit={submit}
      onDismiss={onDismiss}
    >
      {loaded.isBinary && (
        <Alert type="warning">
          The current user data is not text, for example a gzip archive, so it is not shown here.
          Saving replaces it with the text you enter.
        </Alert>
      )}
      <FormField label="Current user data">
        <Box variant="code">{loaded.userData || '-'}</Box>
      </FormField>
      <FormField
        label="New user data"
        description="Enter the user data as text. It runs at the next start of the instance."
        constraintText={`Up to ${MAX_USER_DATA_LENGTH / 1024} KB.`}
        errorText={tooLong ? `User data can have up to ${MAX_USER_DATA_LENGTH} characters.` : null}
        controlId="new-user-data"
      >
        <Textarea
          controlId="new-user-data"
          rows={TEXTAREA_ROWS}
          spellcheck={false}
          value={userData}
          onChange={({ detail }) => setUserData(detail.value)}
        />
      </FormField>
    </InstanceSettingModal>
  );
}

export function EditUserDataModal({ instance, onDismiss }: EditUserDataModalProps) {
  const current = useInstanceUserData(instance.instanceId);
  if (current.data !== undefined) {
    return <UserDataForm instance={instance} current={current.data} onDismiss={onDismiss} />;
  }
  return (
    <InstanceSettingModal
      header="Edit user data"
      instanceId={instance.instanceId}
      submitDisabled
      onSubmit={() => undefined}
      onDismiss={onDismiss}
    >
      {current.error ? (
        <Alert type="error" header="Failed to load user data">
          {current.error.message}
        </Alert>
      ) : (
        <Spinner />
      )}
    </InstanceSettingModal>
  );
}
