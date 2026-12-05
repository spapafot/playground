import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';

import { parseWholeNumber } from '../../../utils/duration';
import { POLL_LIMITS, type PollSettings } from './use-message-poller';

interface PollSettingsModalProps {
  settings: PollSettings;
  onSave: (settings: PollSettings) => void;
  onDismiss: () => void;
}

const DURATION_CONSTRAINT =
  `Should be between ${POLL_LIMITS.durationSeconds.min} and ` +
  `${POLL_LIMITS.durationSeconds.max} seconds.`;
const MAX_MESSAGES_CONSTRAINT = `Should be between ${POLL_LIMITS.maxMessages.min} and ${POLL_LIMITS.maxMessages.max}.`;

function parseWithin(text: string, limits: { min: number; max: number }): number | null {
  const value = parseWholeNumber(text);
  return value !== null && value >= limits.min && value <= limits.max ? value : null;
}

/** Mounted only while open, so it always starts from the current settings. */
export function PollSettingsModal({ settings, onSave, onDismiss }: PollSettingsModalProps) {
  const [durationText, setDurationText] = useState(String(settings.durationSeconds));
  const [maxMessagesText, setMaxMessagesText] = useState(String(settings.maxMessages));
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const durationSeconds = parseWithin(durationText, POLL_LIMITS.durationSeconds);
  const maxMessages = parseWithin(maxMessagesText, POLL_LIMITS.maxMessages);

  function save(event?: FormEvent): void {
    event?.preventDefault();
    setHasSubmitted(true);
    if (durationSeconds !== null && maxMessages !== null) {
      onSave({ durationSeconds, maxMessages });
    }
  }

  return (
    <Modal
      visible
      header="Edit poll settings"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => save()}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={save} noValidate>
        <SpaceBetween size="l">
          <FormField
            label="Polling duration"
            description="How long to poll for messages, in seconds."
            constraintText={DURATION_CONSTRAINT}
            errorText={hasSubmitted && durationSeconds === null ? DURATION_CONSTRAINT : undefined}
          >
            <Input
              type="number"
              inputMode="numeric"
              value={durationText}
              onChange={({ detail }) => setDurationText(detail.value)}
            />
          </FormField>
          <FormField
            label="Maximum message count"
            description="Polling stops when this many messages have been received."
            constraintText={MAX_MESSAGES_CONSTRAINT}
            errorText={hasSubmitted && maxMessages === null ? MAX_MESSAGES_CONSTRAINT : undefined}
          >
            <Input
              type="number"
              inputMode="numeric"
              value={maxMessagesText}
              onChange={({ detail }) => setMaxMessagesText(detail.value)}
            />
          </FormField>
        </SpaceBetween>
      </form>
    </Modal>
  );
}
