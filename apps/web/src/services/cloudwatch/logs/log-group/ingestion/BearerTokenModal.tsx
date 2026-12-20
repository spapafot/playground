import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../../../shell/notifications';
import { useSetBearerTokenAuthentication } from './ingestion-queries';

interface BearerTokenModalProps {
  logGroupName: string;
  isEnabled: boolean;
  onDismiss: () => void;
}

/** Built without a capture: one switch, as PutBearerTokenAuthentication takes it. */
export function BearerTokenModal({ logGroupName, isEnabled, onDismiss }: BearerTokenModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setBearerToken = useSetBearerTokenAuthentication(logGroupName);
  const [checked, setChecked] = useState(isEnabled);

  function save(): void {
    setBearerToken.mutate(checked, {
      onSuccess: () => {
        const state = checked ? 'turned on' : 'turned off';
        notify({
          type: 'success',
          content: `Bearer token authentication ${state} for log group ${logGroupName}.`,
        });
      },
      onError: (error) => reportError(error, 'Failed to update bearer token authentication'),
      onSettled: onDismiss,
    });
  }

  return (
    <Modal
      visible
      header="Edit bearer token authentication"
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={onDismiss}>Cancel</Button>
            <Button variant="primary" loading={setBearerToken.isPending} onClick={save}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <FormField
        label="Bearer token authentication"
        description="Lets clients send log events to this log group over HTTP with a bearer token instead of signing each request."
      >
        <Toggle checked={checked} onChange={({ detail }) => setChecked(detail.checked)}>
          {checked ? 'On' : 'Off'}
        </Toggle>
      </FormField>
    </Modal>
  );
}
