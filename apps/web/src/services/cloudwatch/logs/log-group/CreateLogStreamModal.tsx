import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import { useState, type FormEvent } from 'react';

import { type ApiError, isUnsupported } from '../../../../api/client';
import { dialogFailure } from '../../../../components/dialog-failure';
import { FormModal } from '../../../../components/FormModal';
import { useNotifications } from '../../../../shell/notifications';
import { useCreateLogStream } from '../logs-queries';

const MAX_NAME_LENGTH = 512;
/** CreateLogStream refuses ":" and "*" in stream names. */
const FORBIDDEN_CHARACTERS = /[:*]/;
const HTTP_BAD_REQUEST = 400;
const HTTP_CONFLICT = 409;

function validateStreamName(name: string): string | undefined {
  if (!name) return 'Enter a log stream name.';
  if (name.length > MAX_NAME_LENGTH) {
    return `Log stream names can have up to ${MAX_NAME_LENGTH} characters.`;
  }
  if (FORBIDDEN_CHARACTERS.test(name)) return 'Log stream names cannot contain ":" or "*".';
  return undefined;
}

function isNameError(error: ApiError | null): boolean {
  if (error === null || isUnsupported(error)) return false;
  return error.status === HTTP_CONFLICT || error.status === HTTP_BAD_REQUEST;
}

interface CreateLogStreamModalProps {
  logGroupName: string;
  onDismiss: () => void;
}

/** The console's "Create log stream" dialog. Mount it only while it is open. */
export function CreateLogStreamModal({ logGroupName, onDismiss }: CreateLogStreamModalProps) {
  const { notify } = useNotifications();
  const createLogStream = useCreateLogStream(logGroupName);
  const [name, setName] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [apiError, setApiError] = useState<string>();
  const errorText = (hasSubmitted ? validateStreamName(name) : undefined) ?? apiError;

  function create(): void {
    setHasSubmitted(true);
    if (validateStreamName(name) || createLogStream.isPending) {
      return;
    }
    createLogStream.mutate(name, {
      onSuccess: () => {
        notify({ type: 'success', content: `Log stream ${name} created successfully.` });
        onDismiss();
      },
      onError: (error) => {
        if (isNameError(error)) setApiError(error.message);
      },
    });
  }

  // Lets Enter in the name field create the stream, like the primary button.
  function submit(event: FormEvent): void {
    event.preventDefault();
    create();
  }

  return (
    <FormModal
      header="Create log stream"
      saveLabel="Create"
      saving={createLogStream.isPending}
      error={
        isNameError(createLogStream.error)
          ? undefined
          : dialogFailure(createLogStream.error, 'Failed to create log stream')
      }
      onSave={create}
      onDismiss={onDismiss}
    >
      <form onSubmit={submit} noValidate>
        <FormField label="Log stream name" errorText={errorText}>
          <Input
            value={name}
            ariaRequired
            onChange={({ detail }) => {
              setApiError(undefined);
              setName(detail.value);
            }}
          />
        </FormField>
      </form>
    </FormModal>
  );
}
