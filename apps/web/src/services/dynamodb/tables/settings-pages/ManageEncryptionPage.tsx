import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { dynamodbPaths } from '../../dynamodb-paths';
import { useUpdateTable } from '../../dynamodb-queries';
import type { TableDetail } from '../../dynamodb-types';
import {
  encryptionDraftFromTable,
  isEncryptionChanged,
  toEncryptionInput,
  validateEncryption,
} from '../encryption/encryption-form';
import { EncryptionAtRestFields } from '../encryption/EncryptionAtRestFields';
import { TableLoader } from '../TableLoader';
import { TableSettingsForm } from './TableSettingsForm';

function ManageEncryptionForm({ table }: { table: TableDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateTable = useUpdateTable(table.name);
  const [draft, setDraft] = useState(() => encryptionDraftFromTable(table));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const tablePath = dynamodbPaths.table(table.name);

  function save(): void {
    setHasSubmitted(true);
    if (validateEncryption(draft)) {
      return;
    }
    if (!isEncryptionChanged(draft, table)) {
      navigate(tablePath);
      return;
    }
    updateTable.mutate(
      { encryption: toEncryptionInput(draft) },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `The encryption of ${table.name} was updated.` });
          navigate(tablePath);
        },
        onError: (error) => reportError(error, 'Failed to update the encryption'),
      },
    );
  }

  return (
    <TableSettingsForm
      tableName={table.name}
      title="Manage encryption"
      isSubmitting={updateTable.isPending}
      onSubmit={save}
    >
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Encryption at rest" />}
            description="All user data stored in Amazon DynamoDB is fully encrypted at rest. Choose the key that encrypts this table."
          >
            Encryption at rest
          </Header>
        }
      >
        <EncryptionAtRestFields
          draft={draft}
          errorText={hasSubmitted ? validateEncryption(draft) : undefined}
          onChange={setDraft}
        />
      </Container>
    </TableSettingsForm>
  );
}

/** Built without a capture. */
export function ManageEncryptionPage() {
  return <TableLoader>{(table) => <ManageEncryptionForm table={table} />}</TableLoader>;
}
