import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { EMPTY_VALUE } from '../../../config';
import { formatEncryptionKey, formatOwningService } from '../secretsmanager-format';
import { useEncryptionKeys } from '../secretsmanager-queries';
import type { SecretDetail } from '../secretsmanager-types';
import { EditDescriptionModal } from './EditDescriptionModal';
import { EditEncryptionKeyModal } from './EditEncryptionKeyModal';
import { ScheduleDeletionModal } from './ScheduleDeletionModal';
import { ownedActionReason, type SecretRestrictions } from './secret-restrictions';

const DETAIL_COLUMNS = 2;

type DetailsAction = 'edit-description' | 'edit-encryption-key' | 'delete-secret';

interface SecretDetailsContainerProps {
  secret: SecretDetail;
  restrictions: SecretRestrictions;
  onRefresh: () => void;
  onSchedulingDeletionChange: (isScheduling: boolean) => void;
}

export function SecretDetailsContainer({
  secret,
  restrictions,
  onRefresh,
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

  const encryptionKey = formatEncryptionKey(secret.kmsKeyId, keys.data);
  const details: KeyValuePairsProps.Item[] = [
    {
      type: 'group',
      items: [
        {
          label: 'Encryption key',
          value: <CopyableValue label="Encryption key" value={encryptionKey} />,
        },
        { label: 'Secret name', value: <CopyableValue label="Secret name" value={secret.name} /> },
        { label: 'Secret ARN', value: <CopyableValue label="Secret ARN" value={secret.arn} /> },
      ],
    },
    {
      type: 'group',
      items: [
        { label: 'Secret description', value: secret.description || EMPTY_VALUE },
        { label: 'Secret type', value: secret.type || EMPTY_VALUE },
        ...(secret.owningService
          ? [{ label: 'Owning service', value: formatOwningService(secret.owningService) }]
          : []),
        // Secrets Manager names the primary Region only once the secret has replicas
        ...(secret.primaryRegion ? [{ label: 'Primary Region', value: secret.primaryRegion }] : []),
      ],
    },
  ];

  const close = () => setOpenAction(null);

  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button iconName="refresh" ariaLabel="Refresh secret details" onClick={onRefresh} />
              <ButtonDropdown
                ariaLabel="Secret details actions"
                items={actionItems}
                onItemClick={({ detail }) => setOpenAction(detail.id as DetailsAction)}
              >
                Actions
              </ButtonDropdown>
            </SpaceBetween>
          }
        >
          Secret details
        </Header>
      }
    >
      <KeyValuePairs columns={DETAIL_COLUMNS} items={details} />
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
