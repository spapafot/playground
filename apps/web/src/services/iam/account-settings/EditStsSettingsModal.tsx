import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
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
  const reportError = useReportError();
  const setStsSettings = useSetStsSettings();
  const [version, setVersion] = useState(settings.globalEndpointTokenVersion);

  function save(): void {
    setStsSettings.mutate(
      { globalEndpointTokenVersion: version },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'Global endpoint session tokens updated.' });
          onDismiss();
        },
        onError: (error) => reportError(error, 'Failed to update the STS settings'),
      },
    );
  }

  return (
    <Modal
      visible
      onDismiss={onDismiss}
      header="Edit global endpoint session tokens"
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={setStsSettings.isPending} onClick={save}>
              Save changes
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <RadioGroup
        ariaLabel="Session tokens from the global endpoint"
        value={version}
        onChange={({ detail }) => setVersion(detail.value as GlobalEndpointTokenVersion)}
        items={TOKEN_VERSION_OPTIONS}
      />
    </Modal>
  );
}
