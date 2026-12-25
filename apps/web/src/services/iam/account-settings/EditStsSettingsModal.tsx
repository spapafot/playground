import RadioGroup from '@cloudscape-design/components/radio-group';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import type { GlobalEndpointTokenVersion, StsSettings } from './account-settings-api';
import { useSetStsSettings } from './account-settings-queries';

const TOKEN_VERSION_OPTIONS: {
  value: GlobalEndpointTokenVersion;
  label: string;
  description: string;
}[] = [
  {
    value: 'v1Token',
    label: 'Valid only in AWS Regions enabled by default',
    description: 'Session tokens are smaller and work in the Regions that are on by default.',
  },
  {
    value: 'v2Token',
    label: 'Valid in all AWS Regions',
    description: 'Session tokens are larger and also work in Regions that you opt in to.',
  },
];

interface EditStsSettingsModalProps {
  settings: StsSettings;
  onDismiss: () => void;
}

export function EditStsSettingsModal({ settings, onDismiss }: EditStsSettingsModalProps) {
  const { notify } = useNotifications();
  const setStsSettings = useSetStsSettings();
  const [openedVersion] = useState(settings.globalEndpointTokenVersion);
  const [version, setVersion] = useState(openedVersion);

  function save(): void {
    if (version === openedVersion) {
      onDismiss();
      return;
    }
    setStsSettings.mutate(
      { globalEndpointTokenVersion: version },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'Global endpoint session tokens updated.' });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Edit global endpoint session tokens"
      saving={setStsSettings.isPending}
      error={dialogFailure(setStsSettings.error, 'Failed to update the STS settings')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <RadioGroup
        ariaLabel="Session tokens from the global endpoint"
        value={version}
        onChange={({ detail }) => setVersion(detail.value as GlobalEndpointTokenVersion)}
        items={TOKEN_VERSION_OPTIONS}
      />
    </FormModal>
  );
}
