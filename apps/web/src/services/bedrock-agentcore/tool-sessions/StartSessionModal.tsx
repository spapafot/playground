import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { useStartSession } from './tool-sessions-queries';
import type { SessionTool } from './tool-sessions-types';

const MAX_NAME_LENGTH = 100;
const MIN_TIMEOUT_SECONDS = 60;
const MAX_TIMEOUT_SECONDS = 28_800;
/** What AWS uses when a session is started without a timeout. */
const DEFAULT_TIMEOUT_SECONDS: Record<SessionTool, number> = {
  browser: 3600,
  'code-interpreter': 900,
};

function nameError(name: string): string | undefined {
  return name.trim().length > MAX_NAME_LENGTH ? 'Use at most 100 characters.' : undefined;
}

function timeoutError(timeout: string): string | undefined {
  const seconds = Number(timeout);
  const isValid =
    /^\d+$/.test(timeout.trim()) &&
    seconds >= MIN_TIMEOUT_SECONDS &&
    seconds <= MAX_TIMEOUT_SECONDS;
  return isValid ? undefined : 'Enter a whole number from 60 to 28800.';
}

interface StartSessionModalProps {
  tool: SessionTool;
  toolId: string;
  onDismiss: () => void;
  onStarted: (sessionId: string) => void;
}

/** Built without a capture. Mount it only while it is open. */
export function StartSessionModal({ tool, toolId, onDismiss, onStarted }: StartSessionModalProps) {
  const { notify } = useNotifications();
  const startSession = useStartSession(tool, toolId);
  const [name, setName] = useState('');
  const [timeout, setTimeoutValue] = useState(String(DEFAULT_TIMEOUT_SECONDS[tool]));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = { name: nameError(name), timeout: timeoutError(timeout) };

  function start(): void {
    setHasSubmitted(true);
    if (errors.name || errors.timeout) return;
    startSession.mutate(
      { ...(name.trim() ? { name: name.trim() } : {}), timeoutSeconds: Number(timeout) },
      {
        onSuccess: ({ id }) => {
          notify({ type: 'success', content: `Session ${id} was started.` });
          onStarted(id);
        },
      },
    );
  }

  return (
    <FormModal
      header="Start session"
      saveLabel="Start session"
      saving={startSession.isPending}
      error={dialogFailure(startSession.error, 'Failed to start the session')}
      onSave={start}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField
          label={
            <>
              Session name - <i>optional</i>
            </>
          }
          constraintText="Up to 100 characters. The name does not have to be unique."
          errorText={hasSubmitted && errors.name}
        >
          <Input value={name} onChange={({ detail }) => setName(detail.value)} />
        </FormField>
        <FormField
          label="Session timeout"
          description="The session ends after this time, also while it is in use."
          constraintText="60 to 28800 seconds."
          errorText={hasSubmitted && errors.timeout}
        >
          <Input
            inputMode="numeric"
            value={timeout}
            onChange={({ detail }) => setTimeoutValue(detail.value)}
          />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
