import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { useNotifications } from '../../../shell/notifications';
import { formatEncryptionType } from '../s3-format';
import {
  encryptionError,
  EncryptionFields,
  type EncryptionChoice,
  type EncryptionChoiceType,
} from './EncryptionFields';

export interface StoredEncryption {
  type: EncryptionChoiceType;
  kmsKeyId: string | null;
}

interface EncryptionSectionProps {
  description: string;
  encryption: StoredEncryption;
  /** Left out where the encryption is fixed once the resource exists. */
  mutation?: UseMutationResult<void, ApiError, EncryptionChoice>;
}

function EditEncryptionModal({
  encryption,
  mutation,
  onDismiss,
}: {
  encryption: StoredEncryption;
  mutation: UseMutationResult<void, ApiError, EncryptionChoice>;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const [choice, setChoice] = useState<EncryptionChoice>({
    type: encryption.type,
    kmsKeyId: encryption.kmsKeyId ?? '',
  });
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errorText = encryptionError(choice);

  function save(): void {
    setIsSubmitted(true);
    if (errorText) return;
    mutation.mutate(choice, {
      onSuccess: () => {
        notify({ type: 'success', content: 'Successfully edited default encryption.' });
        onDismiss();
      },
    });
  }

  return (
    <Modal
      visible
      size="large"
      header="Edit default encryption"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={mutation.isPending} onClick={save}>
              Save changes
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <EncryptionFields
          value={choice}
          onChange={setChoice}
          errorText={isSubmitted ? errorText : undefined}
        />
        {mutation.error && (
          <Alert type="error" header="Failed to edit default encryption">
            {mutation.error.message}
          </Alert>
        )}
      </SpaceBetween>
    </Modal>
  );
}

/** A resource's default encryption, with an edit dialog where it can change. */
export function EncryptionSection({ description, encryption, mutation }: EncryptionSectionProps) {
  const [isEditing, setIsEditing] = useState(false);

  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            description={description}
            actions={mutation && <Button onClick={() => setIsEditing(true)}>Edit</Button>}
          >
            Default encryption
          </Header>
        }
      >
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Encryption type', value: formatEncryptionType(encryption.type) },
            ...(encryption.kmsKeyId
              ? [
                  {
                    label: 'Encryption key ARN',
                    value: <CopyableValue label="Encryption key" value={encryption.kmsKeyId} />,
                  },
                ]
              : []),
          ]}
        />
      </Container>
      {isEditing && mutation && (
        <EditEncryptionModal
          encryption={encryption}
          mutation={mutation}
          onDismiss={() => setIsEditing(false)}
        />
      )}
    </>
  );
}
