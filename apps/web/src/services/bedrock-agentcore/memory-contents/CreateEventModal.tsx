import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import {
  ACTOR_ID_CONSTRAINT,
  SESSION_ID_CONSTRAINT,
  validateActorId,
  validateMessage,
  validateSessionId,
} from './memory-contents-form';
import { EVENT_ROLE_OPTIONS } from './memory-contents-format';
import { useCreateEvent } from './memory-contents-queries';
import type { ActorSession, EventRole, MemoryEvent } from './memory-contents-types';

interface CreateEventModalProps {
  memoryId: string;
  /** The session that the page shows, to add to. */
  session: ActorSession | undefined;
  onDismiss: () => void;
  onCreated: (event: MemoryEvent) => void;
}

/** Built without a capture: one message of a conversation. Mount it only while it is open. */
export function CreateEventModal({
  memoryId,
  session,
  onDismiss,
  onCreated,
}: CreateEventModalProps) {
  const { notify } = useNotifications();
  const createEvent = useCreateEvent(memoryId);
  const [actorId, setActorId] = useState(session?.actorId ?? '');
  const [sessionId, setSessionId] = useState(session?.sessionId ?? '');
  const [role, setRole] = useState<EventRole>('USER');
  const [text, setText] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = {
    actorId: validateActorId(actorId),
    sessionId: validateSessionId(sessionId),
    text: validateMessage(text),
  };
  const shownErrors = hasSubmitted ? errors : undefined;

  function save(): void {
    setHasSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    createEvent.mutate(
      {
        actorId: actorId.trim(),
        ...(sessionId.trim() ? { sessionId: sessionId.trim() } : {}),
        role,
        text,
      },
      {
        onSuccess: (event) => {
          notify({ type: 'success', content: `Event ${event.id} was created.` });
          onCreated(event);
        },
      },
    );
  }

  return (
    <FormModal
      header="Create event"
      saveLabel="Create event"
      saving={createEvent.isPending}
      error={dialogFailure(createEvent.error, 'Failed to create event')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField
          label="Actor ID"
          description="Who the agent talks to, such as a user."
          constraintText={ACTOR_ID_CONSTRAINT}
          errorText={shownErrors?.actorId}
        >
          <Input value={actorId} onChange={({ detail }) => setActorId(detail.value)} />
        </FormField>
        <FormField
          label={
            <>
              Session ID - <i>optional</i>
            </>
          }
          description="Leave it empty to start a session."
          constraintText={SESSION_ID_CONSTRAINT}
          errorText={shownErrors?.sessionId}
        >
          <Input value={sessionId} onChange={({ detail }) => setSessionId(detail.value)} />
        </FormField>
        <FormField label="Role" description="Who wrote the message.">
          <Select
            selectedOption={EVENT_ROLE_OPTIONS.find(({ value }) => value === role) ?? null}
            options={EVENT_ROLE_OPTIONS}
            onChange={({ detail }) => setRole(detail.selectedOption.value as EventRole)}
          />
        </FormField>
        <FormField label="Message" errorText={shownErrors?.text}>
          <Textarea value={text} onChange={({ detail }) => setText(detail.value)} />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
