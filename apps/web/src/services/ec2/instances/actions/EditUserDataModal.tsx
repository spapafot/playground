import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Spinner from '@cloudscape-design/components/spinner';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { dialogFailure } from '../../../../components/dialog-failure';
import { userDataError } from '../../launch/user-data';
import { instancesApi } from '../instances-api';
import { useInstanceUserData } from '../instances-queries';
import type { InstanceSummary, InstanceUserData } from '../instances-types';
import { InstanceSettingModal } from './InstanceSettingModal';
import { useSaveSetting } from './SettingModals';

interface EditUserDataModalProps {
  instance: InstanceSummary;
  onDismiss: () => void;
}

const TEXTAREA_ROWS = 10;

function UserDataForm({
  instance,
  current,
  onDismiss,
}: EditUserDataModalProps & { current: InstanceUserData }) {
  const [loaded] = useState(current);
  const [userData, setUserData] = useState(loaded.userData);
  const save = useSaveSetting(
    (text: string) => instancesApi.setUserData(instance.instanceId, text, loaded),
    {
      success: `Successfully updated user data for ${instance.instanceId}`,
      failure: 'Failed to update user data',
    },
    onDismiss,
  );
  const sizeError = userDataError({ userData, userDataEncoded: false });
  // For binary user data, an unchanged and empty text would delete what the user cannot see here
  const isChanged = userData !== loaded.userData;

  return (
    <InstanceSettingModal
      header="Edit user data"
      instanceId={instance.instanceId}
      size="large"
      submitDisabled={Boolean(sizeError) || !isChanged}
      loading={save.isPending}
      error={save.error}
      onSubmit={() => save.submit(userData)}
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
        constraintText="Up to 16 KB."
        errorText={sizeError}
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
      error={dialogFailure(current.error, 'Failed to load user data')}
      onSubmit={() => undefined}
      onDismiss={onDismiss}
    >
      {!current.error && <Spinner />}
    </InstanceSettingModal>
  );
}
