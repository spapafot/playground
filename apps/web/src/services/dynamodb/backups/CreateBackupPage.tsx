import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { TableSelect } from '../components/TableSelect';
import { dynamodbPaths, readTableParam } from '../dynamodb-paths';
import { useCreateBackup } from './backups-queries';

const BACKUP_NAME_PATTERN = /^[A-Za-z0-9_.-]{3,255}$/;
const BACKUP_NAME_CONSTRAINT =
  'Between 3 and 255 characters, containing only letters, numbers, underscores (_), hyphens (-) and periods (.).';

export function validateBackupName(name: string): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) {
    return 'Enter a backup name.';
  }
  return BACKUP_NAME_PATTERN.test(trimmed) ? undefined : BACKUP_NAME_CONSTRAINT;
}

/** Built without a capture: an on-demand DynamoDB backup of one table. */
export function CreateBackupPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createBackup = useCreateBackup();
  const initialTable = readTableParam(searchParams);
  const [tableName, setTableName] = useState(initialTable);
  const [backupName, setBackupName] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const tableError = hasSubmitted && !tableName ? 'Choose a source table.' : undefined;
  const nameError = hasSubmitted ? validateBackupName(backupName) : undefined;
  const returnPath = initialTable
    ? dynamodbPaths.table(initialTable, 'backups')
    : dynamodbPaths.backups;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!tableName || validateBackupName(backupName)) {
      return;
    }
    const name = backupName.trim();
    createBackup.mutate(
      { tableName, backupName: name },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Creating the backup ${name} of ${tableName}.` });
          navigate(returnPath);
        },
        onError: (error) => reportError(error, `Failed to create the backup ${name}`),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description="An on-demand backup keeps a full copy of the table until you delete it."
          >
            Create backup
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create backup"
            isSubmitting={createBackup.isPending}
            onCancel={() => navigate(returnPath)}
          />
        }
      >
        <Container
          header={
            <Header variant="h2" info={<InfoLink topic="Backup settings" />}>
              Backup settings
            </Header>
          }
        >
          <SpaceBetween size="l">
            <FormField label="Source table" errorText={tableError}>
              <TableSelect
                value={tableName}
                ariaLabel="Source table"
                invalid={tableError !== undefined}
                onChange={setTableName}
              />
            </FormField>
            <FormField
              label="Backup name"
              constraintText={BACKUP_NAME_CONSTRAINT}
              errorText={nameError}
            >
              <Input
                value={backupName}
                placeholder="Enter backup name"
                ariaLabel="Backup name"
                onChange={({ detail }) => setBackupName(detail.value)}
              />
            </FormField>
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}
