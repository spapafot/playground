import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { StatusLabel } from '../../components/LastUpdated';
import { getOnOffDisplay } from '../../dynamodb-format';
import { useUpdateTable } from '../../dynamodb-queries';
import type { TableDetail } from '../../dynamodb-types';
import { DELETION_PROTECTION_DESCRIPTION } from '../table-texts';

const PAIR_COLUMNS = 2;

interface DeletionProtectionModalProps {
  table: TableDetail;
  onDismiss: () => void;
}

function DeletionProtectionModal({ table, onDismiss }: DeletionProtectionModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateTable = useUpdateTable(table.name);
  const turnOn = !table.deletionProtection;
  const actionLabel = turnOn ? 'Turn on' : 'Turn off';

  function confirm(): void {
    updateTable.mutate(
      { deletionProtection: turnOn },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: `Deletion protection is turned ${turnOn ? 'on' : 'off'} for ${table.name}.`,
          }),
        onError: (error) => reportError(error, 'Failed to update deletion protection'),
        onSettled: onDismiss,
      },
    );
  }

  return (
    <Modal
      visible
      header={`${actionLabel} deletion protection?`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={updateTable.isPending} onClick={confirm}>
              {actionLabel}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      {DELETION_PROTECTION_DESCRIPTION}
    </Modal>
  );
}

export function DeletionProtectionContainer({ table }: { table: TableDetail }) {
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Deletion protection" />}
          description={DELETION_PROTECTION_DESCRIPTION}
          actions={
            <Button onClick={() => setIsModalOpen(true)}>
              {table.deletionProtection ? 'Turn off' : 'Turn on'}
            </Button>
          }
        >
          Deletion protection
        </Header>
      }
    >
      <KeyValuePairs
        columns={PAIR_COLUMNS}
        items={[
          {
            label: 'Deletion protection',
            value: <StatusLabel display={getOnOffDisplay(table.deletionProtection)} />,
          },
        ]}
      />
      {isModalOpen && (
        <DeletionProtectionModal table={table} onDismiss={() => setIsModalOpen(false)} />
      )}
    </Container>
  );
}
