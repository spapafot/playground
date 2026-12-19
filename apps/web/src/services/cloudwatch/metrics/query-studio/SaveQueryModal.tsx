import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';

import { validateQueryPath } from './query-path';

interface SaveQueryModalProps {
  title: string;
  submitLabel: string;
  initialPath: string;
  /** Names of the other saved queries, and names the API refused. */
  takenPaths: readonly string[];
  isSubmitting: boolean;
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
    <Modal
      visible
      header={title}
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={isSubmitting} onClick={() => submit()}>
              {submitLabel}
            </Button>
          </SpaceBetween>
        </Box>
      }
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
    </Modal>
  );
}
