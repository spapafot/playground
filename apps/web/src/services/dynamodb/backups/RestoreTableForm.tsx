import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { ApiError } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { dynamodbPaths } from '../dynamodb-paths';
import type { RestoreOptions } from '../dynamodb-types';
import {
  TABLE_NAME_CONSTRAINT,
  validateTableName,
} from '../tables/create-table/create-table-model';
import {
  DEFAULT_ENCRYPTION_DRAFT,
  toEncryptionInput,
  validateEncryption,
} from '../tables/encryption/encryption-form';
import { EncryptionAtRestFields } from '../tables/encryption/EncryptionAtRestFields';

const HTTP_CONFLICT = 409;

interface RestoreTableFormProps<Input extends RestoreOptions> {
  /** What is restored, shown in the page description. */
  sourceDescription: string;
  restore: UseMutationResult<{ name: string }, ApiError, Input>;
  /** Adds the fields of one kind of restore, such as the point in time, to the options. */
  buildInput: (options: RestoreOptions) => Input | null;
  /** Fields before the table name, such as the restore point. */
  sourceFields?: ReactNode;
  /** Validates the source fields when the form is submitted. */
  onValidate?: () => boolean;
  cancelPath: string;
}

/** Built without a capture: the shared form of restoring a backup or a point in time. */
export function RestoreTableForm<Input extends RestoreOptions>({
  sourceDescription,
  restore,
  buildInput,
  sourceFields,
  onValidate,
  cancelPath,
}: RestoreTableFormProps<Input>) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [tableName, setTableName] = useState('');
  const [includeIndexes, setIncludeIndexes] = useState(true);
  const [encryption, setEncryption] = useState(DEFAULT_ENCRYPTION_DRAFT);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  // The name DynamoDB refused as taken; the error stays on the field until the name changes
  const [takenName, setTakenName] = useState<string | null>(null);
  const nameError =
    (hasSubmitted ? validateTableName(tableName) : undefined) ??
    (takenName !== null && takenName === tableName.trim()
      ? `A table named ${takenName} already exists. Enter another name.`
      : undefined);
  const encryptionError = hasSubmitted ? validateEncryption(encryption) : undefined;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    const isSourceValid = onValidate ? onValidate() : true;
    if (!isSourceValid || validateTableName(tableName) || validateEncryption(encryption)) {
      return;
    }
    const input = buildInput({
      targetTableName: tableName.trim(),
      includeIndexes,
      encryption: toEncryptionInput(encryption),
    });
    if (!input) {
      return;
    }
    restore.mutate(input, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Restoring to the new table ${input.targetTableName}. It will be available once the restore is complete.`,
        });
        navigate(dynamodbPaths.tables);
      },
      onError: (error) => {
        if (error instanceof ApiError && error.status === HTTP_CONFLICT) {
          setTakenName(input.targetTableName);
          return;
        }
        reportError(error, `Failed to restore to ${input.targetTableName}`);
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" description={sourceDescription}>
            Restore table
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Restore"
            isSubmitting={restore.isPending}
            onCancel={() => navigate(cancelPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header
                variant="h2"
                info={<InfoLink topic="Restore table" />}
                description="DynamoDB restores the data to a new table. Tags, TTL, streams and deletion protection aren't restored."
              >
                Table details
              </Header>
            }
          >
            <SpaceBetween size="l">
              {sourceFields}
              <FormField
                label="Name of restored table"
                constraintText={TABLE_NAME_CONSTRAINT}
                errorText={nameError}
              >
                <Input
                  value={tableName}
                  placeholder="Enter table name"
                  ariaLabel="Name of restored table"
                  onChange={({ detail }) => setTableName(detail.value)}
                />
              </FormField>
              <FormField label="Secondary indexes">
                <RadioGroup
                  ariaLabel="Secondary indexes"
                  value={includeIndexes ? 'all' : 'none'}
                  onChange={({ detail }) => setIncludeIndexes(detail.value === 'all')}
                  items={[
                    {
                      value: 'all',
                      label: 'Restore the entire table',
                      description: 'The new table gets the global and local secondary indexes.',
                    },
                    {
                      value: 'none',
                      label: 'Restore the table without secondary indexes',
                      description: "Faster and cheaper when the indexes aren't needed.",
                    },
                  ]}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Encryption at rest" />}>
                Encryption at rest
              </Header>
            }
          >
            <EncryptionAtRestFields
              draft={encryption}
              errorText={encryptionError}
              onChange={setEncryption}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
