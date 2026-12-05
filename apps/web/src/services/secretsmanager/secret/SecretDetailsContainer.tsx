import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import { useState } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { DEFAULT_REGION, EMPTY_VALUE } from '../../../config';
import { formatEncryptionKey, formatOwningService } from '../secretsmanager-format';
import { useEncryptionKeys } from '../secretsmanager-queries';
import type { SecretDetail } from '../secretsmanager-types';
import { EditDescriptionModal } from './EditDescriptionModal';
import { EditEncryptionKeyModal } from './EditEncryptionKeyModal';
import { ScheduleDeletionModal } from './ScheduleDeletionModal';
import { ownedActionReason, type SecretRestrictions } from './secret-restrictions';

type DetailsAction = 'edit-description' | 'edit-encryption-key' | 'delete-secret';

interface SecretDetailsContainerProps {
  secret: SecretDetail;
  restrictions: SecretRestrictions;
  onSchedulingDeletionChange: (isScheduling: boolean) => void;
}

export function SecretDetailsContainer({
  secret,
  restrictions,
  onSchedulingDeletionChange,
}: SecretDetailsContainerProps) {
  const keys = useEncryptionKeys();
  const [openAction, setOpenAction] = useState<DetailsAction | null>(null);
  const reason = ownedActionReason(restrictions);
  const actionItems: ButtonDropdownProps.Item[] = [
    { id: 'edit-description', text: 'Edit description' },
    { id: 'edit-encryption-key', text: 'Edit encryption key' },
    { id: 'delete-secret', text: 'Delete secret' },
  ].map((item) => ({ ...item, disabled: reason !== undefined, disabledReason: reason }));

  const details: KeyValuePairsProps.Item[] = [
    { label: 'Encryption key', value: formatEncryptionKey(secret.kmsKeyId, keys.data) },
    { label: 'Secret name', value: secret.name },
    { label: 'Secret ARN', value: <CopyableValue label="Secret ARN" value={secret.arn} /> },
    { label: 'Secret description', value: secret.description || EMPTY_VALUE },
    ...(secret.owningService
      ? [{ label: 'Owning service', value: formatOwningService(secret.owningService) }]
      : []),
    // The emulator names a primary Region only once the secret has replicas; it is always its own
    { label: 'Primary Region', value: secret.primaryRegion ?? DEFAULT_REGION },
  ];

  const close = () => setOpenAction(null);

  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <ButtonDropdown
              items={actionItems}
              onItemClick={({ detail }) => setOpenAction(detail.id as DetailsAction)}
            >
              Actions
            </ButtonDropdown>
          }
        >
          Secret details
        </Header>
      }
    >
      <KeyValuePairs columns={3} items={details} />
      {openAction === 'edit-description' && (
        <EditDescriptionModal secret={secret} onDismiss={close} />
      )}
      {openAction === 'edit-encryption-key' && (
        <EditEncryptionKeyModal secret={secret} onDismiss={close} />
      )}
      {openAction === 'delete-secret' && (
        <ScheduleDeletionModal
          secretName={secret.name}
          onDismiss={close}
          onSchedulingChange={onSchedulingDeletionChange}
        />
      )}
    </Container>
  );
}
