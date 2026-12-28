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
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { secretsManagerApi } from '../secretsmanager-api';
import {
  formatDeletedOn,
  formatEncryptionKey,
  formatOwningService,
} from '../secretsmanager-format';
import { useEncryptionKeys, useSecretsManagerMutation } from '../secretsmanager-queries';
import type { SecretDetail } from '../secretsmanager-types';
import { EditDescriptionModal } from './EditDescriptionModal';
import { EditEncryptionKeyModal } from './EditEncryptionKeyModal';
import { ScheduleDeletionModal } from './ScheduleDeletionModal';
import { managedReason } from './secret-restrictions';

const DETAIL_COLUMNS = 2;

type DetailsAction = 'edit-description' | 'edit-encryption-key' | 'delete-secret';

/** The only action on a secret that is scheduled for deletion. */
function CancelDeletionButton({ secretName }: { secretName: string }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const restore = useSecretsManagerMutation(
    () => secretsManagerApi.restoreSecret(secretName),
    () => [secretName],
  );

  function cancelDeletion(): void {
    restore.mutate(undefined, {
      onSuccess: () =>
        notify({ type: 'success', content: `Deletion of secret ${secretName} canceled.` }),
      onError: (error) => reportError(error, 'Failed to cancel deletion'),
    });
  }

  return (
    <DoubleClickGuard>
      <Button loading={restore.isPending} onClick={cancelDeletion}>
        Cancel deletion
      </Button>
    </DoubleClickGuard>
  );
}

interface SecretDetailsContainerProps {
  secret: SecretDetail;
  onRefresh: () => void;
  onSchedulingDeletionChange: (isScheduling: boolean) => void;
}

export function SecretDetailsContainer({
  secret,
  onRefresh,
  onSchedulingDeletionChange,
}: SecretDetailsContainerProps) {
  const keys = useEncryptionKeys();
  const [openAction, setOpenAction] = useState<DetailsAction | null>(null);
  const reason = managedReason(secret);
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
        ...(secret.deletedDate
          ? [{ label: 'Deleted on', value: formatDeletedOn(secret.deletedDate) }]
          : []),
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
              {secret.deletedDate ? (
                <CancelDeletionButton secretName={secret.name} />
              ) : (
                <ButtonDropdown
                  ariaLabel="Secret details actions"
                  items={actionItems}
                  onItemClick={({ detail }) => setOpenAction(detail.id as DetailsAction)}
                >
                  Actions
                </ButtonDropdown>
              )}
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
          secret={secret}
          onDismiss={close}
          onSchedulingChange={onSchedulingDeletionChange}
        />
      )}
    </Container>
  );
}
