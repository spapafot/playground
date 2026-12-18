import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { NotFoundState } from '../../../components/NotFoundState';
import { useNotifications } from '../../../shell/notifications';
import { CreateTagsSection } from '../shared/CreateTagsSection';
import { DEFAULT_ENCRYPTION, encryptionError, EncryptionFields } from '../shared/EncryptionFields';
import { useTagDrafts } from '../shared/use-tag-drafts';
import { tableBucketPaths } from './table-buckets-paths';
import { useCreateTable, useNamespaces } from './table-buckets-queries';
import { identifierError } from './table-buckets-text';
import type { TableColumn } from './table-buckets-types';
import { CreateNamespaceModal } from './TableBucketModals';
import { TableColumnsEditor, toColumnsInput, validateColumns } from './TableColumnsEditor';

export function CreateTablePage() {
  const { bucket: bucketName = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const namespaces = useNamespaces(bucketName);
  const createTable = useCreateTable(bucketName);
  const [name, setName] = useState('');
  const [namespace, setNamespace] = useState<string | null>(null);
  const [columns, setColumns] = useState<TableColumn[]>([]);
  const [hasOwnEncryption, setHasOwnEncryption] = useState(false);
  const [encryption, setEncryption] = useState(DEFAULT_ENCRYPTION);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isCreatingNamespace, setIsCreatingNamespace] = useState(false);
  const tagDrafts = useTagDrafts(isSubmitted);

  const namespaceOptions = (namespaces.data ?? []).map((item) => ({
    value: item.name,
    label: item.name,
  }));
  const nameError = identifierError('table', name);
  const namespaceError = namespace ? undefined : 'Choose a namespace.';
  const keyError = hasOwnEncryption ? encryptionError(encryption, true) : undefined;
  const columnErrors = validateColumns(columns);
  const hasColumnErrors = columnErrors.some((errors) => errors.name ?? errors.type);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (nameError || !namespace || keyError || hasColumnErrors || tagDrafts.hasErrors) return;
    createTable.mutate(
      {
        name,
        namespace,
        columns: toColumnsInput(columns),
        ...(hasOwnEncryption ? { encryption } : {}),
        ...tagDrafts.optionalTagMap(),
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully created table "${name}"` });
          navigate(tableBucketPaths.table({ bucketName, namespace, name }));
        },
      },
    );
  }

  if (isNotFound(namespaces.error)) {
    return (
      <ContentLayout header={<Header variant="h1">Create table</Header>}>
        <NotFoundState
          title="Table bucket not found"
          message={`The table bucket "${bucketName}" does not exist in the emulator.`}
          backHref={tableBucketPaths.list}
          backText="View all table buckets"
        />
      </ContentLayout>
    );
  }

  return (
    <ContentLayout
      header={
        <Header variant="h1" description={`Creates an Apache Iceberg table in ${bucketName}.`}>
          Create table
        </Header>
      }
    >
      <form onSubmit={submit}>
        <Form
          errorText={createTable.error?.message}
          actions={
            <FormActions
              submitLabel="Create table"
              isSubmitting={createTable.isPending}
              onCancel={() => navigate(tableBucketPaths.bucket(bucketName))}
            />
          }
        >
          <SpaceBetween size="l">
            <Container header={<Header variant="h2">General configuration</Header>}>
              <SpaceBetween size="l">
                <FormField
                  label="Namespace"
                  errorText={
                    namespaces.error?.message ?? (isSubmitted ? namespaceError : undefined)
                  }
                  secondaryControl={
                    <Button formAction="none" onClick={() => setIsCreatingNamespace(true)}>
                      Create namespace
                    </Button>
                  }
                >
                  <Select
                    selectedOption={
                      namespaceOptions.find((option) => option.value === namespace) ?? null
                    }
                    options={namespaceOptions}
                    placeholder="Choose a namespace"
                    empty="No namespaces"
                    statusType={namespaces.isPending ? 'loading' : 'finished'}
                    onChange={({ detail }) => setNamespace(detail.selectedOption.value ?? null)}
                  />
                </FormField>
                <FormField
                  label="Table name"
                  constraintText="Lowercase letters, numbers and underscores."
                  errorText={isSubmitted ? nameError : undefined}
                >
                  <Input value={name} onChange={({ detail }) => setName(detail.value)} />
                </FormField>
              </SpaceBetween>
            </Container>
            <Container
              header={
                <Header variant="h2" description="The columns of the table, as Iceberg types.">
                  Schema - <i>optional</i>
                </Header>
              }
            >
              <TableColumnsEditor
                columns={columns}
                errors={isSubmitted ? columnErrors : []}
                onChange={setColumns}
              />
            </Container>
            <Container header={<Header variant="h2">Encryption</Header>}>
              <SpaceBetween size="l">
                <Checkbox
                  checked={hasOwnEncryption}
                  onChange={({ detail }) => setHasOwnEncryption(detail.checked)}
                  description="Otherwise the table takes the default encryption of the table bucket. The encryption of a table can't be changed later."
                >
                  Specify the encryption of this table
                </Checkbox>
                {hasOwnEncryption && (
                  <EncryptionFields
                    value={encryption}
                    onChange={setEncryption}
                    isKeyArnOnly
                    errorText={isSubmitted ? keyError : undefined}
                  />
                )}
              </SpaceBetween>
            </Container>
            <CreateTagsSection
              resourceLabel="tables"
              tags={tagDrafts.tags}
              keyErrors={tagDrafts.shownErrors}
              onChange={tagDrafts.setTags}
            />
          </SpaceBetween>
        </Form>
      </form>
      {isCreatingNamespace && (
        <CreateNamespaceModal
          bucketName={bucketName}
          onDismiss={() => setIsCreatingNamespace(false)}
          onCreated={setNamespace}
        />
      )}
    </ContentLayout>
  );
}
