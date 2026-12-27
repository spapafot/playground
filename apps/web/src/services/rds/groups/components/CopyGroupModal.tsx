import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { descriptionError, groupIdentifierError } from '../groups-format';
import type { CopyTarget } from '../groups-types';

interface CopyGroupModalProps {
  /** "parameter group" or "option group". */
  resourceLabel: string;
  sourceName: string;
  constraintText: string;
  isCopying: boolean;
  onCopy: (target: CopyTarget) => void;
  onDismiss: () => void;
}

/** Copy parameter group and Copy option group (built without a capture). */
export function CopyGroupModal({
  resourceLabel,
  sourceName,
  constraintText,
  isCopying,
  onCopy,
  onDismiss,
}: CopyGroupModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const nameError = groupIdentifierError(name);
  const descriptionProblem = descriptionError(description);

  function submit(event?: FormEvent): void {
    event?.preventDefault();
    setHasSubmitted(true);
    if (nameError !== null || descriptionProblem !== null) return;
    onCopy({ name, description: description.trim() });
  }

  return (
    <Modal
      visible
      header={`Copy ${resourceLabel}`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={isCopying} onClick={() => submit()}>
                Copy
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={submit} noValidate>
        <SpaceBetween size="l">
          <Box variant="p">
            Creates a new {resourceLabel} with the settings of {sourceName}.
          </Box>
          <FormField
            label={`New ${resourceLabel} name`}
            controlId="copy-group-name"
            constraintText={constraintText}
            errorText={hasSubmitted ? nameError : null}
          >
            <Input
              controlId="copy-group-name"
              value={name}
              invalid={hasSubmitted && nameError !== null}
              onChange={({ detail }) => setName(detail.value)}
            />
          </FormField>
          <FormField
            label="Description"
            controlId="copy-group-description"
            errorText={hasSubmitted ? descriptionProblem : null}
          >
            <Input
              controlId="copy-group-description"
              value={description}
              invalid={hasSubmitted && descriptionProblem !== null}
              onChange={({ detail }) => setDescription(detail.value)}
            />
          </FormField>
        </SpaceBetween>
      </form>
    </Modal>
  );
}
