import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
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
import { FormModal } from './FormModal';

export interface StoredEncryption {
  type: EncryptionChoiceType;
  kmsKeyId: string | null;
}

interface EncryptionSectionProps {
  /** "Default encryption" where the resource holds others, such as a bucket. */
  title?: string;
  description: string;
  encryption: StoredEncryption;
  /** Left out where the encryption is fixed once the resource exists. */
  mutation?: UseMutationResult<void, ApiError, EncryptionChoice>;
  /** See EncryptionFields. */
  kmsKeyDescription?: string;
}

function EditEncryptionModal({
  encryption,
  mutation,
  kmsKeyDescription,
  onDismiss,
}: {
  encryption: StoredEncryption;
  mutation: UseMutationResult<void, ApiError, EncryptionChoice>;
  kmsKeyDescription?: string;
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
    <FormModal
      title="Edit default encryption"
      errorHeader="Failed to edit default encryption"
      error={mutation.error}
      isSubmitting={mutation.isPending}
      onSubmit={save}
      onDismiss={onDismiss}
    >
      <EncryptionFields
        value={choice}
        onChange={setChoice}
        kmsKeyDescription={kmsKeyDescription}
        errorText={isSubmitted ? errorText : undefined}
      />
    </FormModal>
  );
}

/** A resource's default encryption, with an edit dialog where it can change. */
export function EncryptionSection({
  title = 'Default encryption',
  description,
  encryption,
  mutation,
  kmsKeyDescription,
}: EncryptionSectionProps) {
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
            {title}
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
          kmsKeyDescription={kmsKeyDescription}
          onDismiss={() => setIsEditing(false)}
        />
      )}
    </>
  );
}
