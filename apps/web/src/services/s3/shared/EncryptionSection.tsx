import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { saveFailure } from '../../../api/use-loaded-state';
import { CopyableValue } from '../../../components/CopyableValue';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { ChangedSettingAlert } from '../components/ChangedSettingAlert';
import { formatEncryptionType } from '../s3-format';
import {
  encryptionError,
  EncryptionFields,
  toEncryptionInput,
  type EncryptionChoice,
  type EncryptionChoiceType,
} from './EncryptionFields';
import { isSameContent } from './is-same-content';
import { useLoadedValue, type WithLoaded } from './use-loaded-value';

export interface StoredEncryption {
  type: EncryptionChoiceType;
  kmsKeyId: string | null;
}

export type EncryptionChange = WithLoaded<EncryptionChoice, StoredEncryption>;

interface EncryptionSectionProps {
  /** "Default encryption" where the resource holds others, such as a bucket. */
  title?: string;
  description: string;
  encryption: StoredEncryption;
  /** Left out where the encryption is fixed once the resource exists. */
  mutation?: UseMutationResult<void, ApiError, EncryptionChange>;
  /** See EncryptionFields. */
  isKeyArnOnly?: boolean;
}

function EditEncryptionModal({
  encryption,
  mutation,
  isKeyArnOnly,
  onDismiss,
}: {
  encryption: StoredEncryption;
  mutation: UseMutationResult<void, ApiError, EncryptionChange>;
  isKeyArnOnly?: boolean;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const [opened] = useState<EncryptionChoice>({
    type: encryption.type,
    kmsKeyId: encryption.kmsKeyId ?? '',
  });
  const [choice, setChoice] = useState(opened);
  const { loaded, hasChanged, noteRefusal } = useLoadedValue(encryption);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errorText = encryptionError(choice, isKeyArnOnly);

  function save(): void {
    setIsSubmitted(true);
    if (errorText) return;
    if (!hasChanged && isSameContent(toEncryptionInput(choice), toEncryptionInput(opened))) {
      onDismiss();
      return;
    }
    mutation.mutate(
      { ...choice, loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'Successfully edited default encryption.' });
          onDismiss();
        },
        onError: noteRefusal,
      },
    );
  }

  return (
    <FormModal
      size="large"
      header="Edit default encryption"
      error={saveFailure(mutation.error, 'Failed to edit default encryption')}
      saving={mutation.isPending}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <EncryptionFields
          value={choice}
          onChange={setChoice}
          isKeyArnOnly={isKeyArnOnly}
          errorText={isSubmitted ? errorText : undefined}
        />
        {hasChanged && <ChangedSettingAlert setting="The default encryption" />}
      </SpaceBetween>
    </FormModal>
  );
}

/** A resource's default encryption, with an edit dialog where it can change. */
export function EncryptionSection({
  title = 'Default encryption',
  description,
  encryption,
  mutation,
  isKeyArnOnly,
}: EncryptionSectionProps) {
  const [isEditing, setIsEditing] = useState(false);

  function openEdit(): void {
    // Otherwise the dialog opens with the error of the last try
    mutation?.reset();
    setIsEditing(true);
  }

  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            description={description}
            actions={mutation && <Button onClick={openEdit}>Edit</Button>}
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
          isKeyArnOnly={isKeyArnOnly}
          onDismiss={() => setIsEditing(false)}
        />
      )}
    </>
  );
}
