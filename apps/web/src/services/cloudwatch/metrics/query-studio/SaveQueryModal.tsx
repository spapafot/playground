import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import { useState, type FormEvent } from 'react';

import { FormModal } from '../../../../components/FormModal';
import type { FailureMessage } from '../../../../shell/notifications';
import { validateQueryPath } from './query-path';

interface SaveQueryModalProps {
  title: string;
  submitLabel: string;
  initialPath: string;
  /** Names of the other saved queries, and names the API refused. */
  takenPaths: readonly string[];
  isSubmitting: boolean;
  /** Why the last submit failed, when it was not a taken name. */
  failure?: FailureMessage;
  onSubmit: (path: string) => void;
  onDismiss: () => void;
}

/** "Save query" and "Rename query" (built without a capture). Mount it only while it is open. */
export function SaveQueryModal({
  title,
  submitLabel,
  initialPath,
  takenPaths,
  isSubmitting,
  failure,
  onSubmit,
  onDismiss,
}: SaveQueryModalProps) {
  const [path, setPath] = useState(initialPath);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const error = hasSubmitted ? validateQueryPath(path, takenPaths) : null;

  function submit(event?: FormEvent): void {
    event?.preventDefault();
    setHasSubmitted(true);
    if (validateQueryPath(path, takenPaths) !== null) return;
    onSubmit(path.trim());
  }

  return (
    <FormModal
      header={title}
      saveLabel={submitLabel}
      saving={isSubmitting}
      error={failure}
      onSave={() => submit()}
      onDismiss={onDismiss}
    >
      <form onSubmit={submit} noValidate>
        <FormField
          label="Query name"
          description='Put the query in folders with slashes, for example "team/latency".'
          errorText={error}
        >
          <Input
            value={path}
            ariaLabel="Query name"
            onChange={({ detail }) => setPath(detail.value)}
          />
        </FormField>
      </form>
    </FormModal>
  );
}
