import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import { useState } from 'react';

import { saveFailure } from '../../../api/use-loaded-state';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { DeleteResourceModal } from '../shared/DeleteResourceModal';
import {
  useCreateNamespace,
  useDeleteNamespace,
  useDeleteTable,
  useDeleteTableBucket,
} from './table-buckets-queries';
import { identifierError } from './table-buckets-text';
import type { TableId } from './table-buckets-types';

interface DeleteModalProps {
  onDismiss: () => void;
  onDeleted?: () => void;
}

export function DeleteTableBucketModal({
  name,
  onDismiss,
  onDeleted,
}: DeleteModalProps & { name: string }) {
  const deleteBucket = useDeleteTableBucket();

  return (
    <DeleteResourceModal
      resourceType="table bucket"
      resourceName={name}
      mutation={deleteBucket}
      input={name}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      Delete every table and namespace of the table bucket first. Deleting a table bucket can&apos;t
      be undone.
    </DeleteResourceModal>
  );
}

export function DeleteNamespaceModal({
  bucketName,
  name,
  onDismiss,
}: DeleteModalProps & { bucketName: string; name: string }) {
  const deleteNamespace = useDeleteNamespace(bucketName);

  return (
    <DeleteResourceModal
      resourceType="namespace"
      resourceName={name}
      mutation={deleteNamespace}
      input={name}
      onDismiss={onDismiss}
    >
      Only a namespace without tables can be deleted.
    </DeleteResourceModal>
  );
}

export function DeleteTableModal({ id, onDismiss, onDeleted }: DeleteModalProps & { id: TableId }) {
  const deleteTable = useDeleteTable(id.bucketName);

  return (
    <DeleteResourceModal
      resourceType="table"
      resourceName={id.name}
      mutation={deleteTable}
      input={id}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      Deleting the table {id.namespace}.{id.name} deletes its data and can&apos;t be undone.
    </DeleteResourceModal>
  );
}

export function CreateNamespaceModal({
  bucketName,
  onDismiss,
  onCreated,
}: {
  bucketName: string;
  onDismiss: () => void;
  /** Lets a form choose the namespace it just made. */
  onCreated?: (name: string) => void;
}) {
  const { notify } = useNotifications();
  const createNamespace = useCreateNamespace(bucketName);
  const [name, setName] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errorText = identifierError('namespace', name);

  function submit(): void {
    setIsSubmitted(true);
    if (errorText) return;
    createNamespace.mutate(name, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully created namespace "${name}"` });
        onCreated?.(name);
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      size="large"
      header="Create namespace"
      saveLabel="Create namespace"
      error={saveFailure(createNamespace.error, 'Failed to create namespace')}
      saving={createNamespace.isPending}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <FormField
        label="Namespace name"
        description="A namespace groups the tables of a table bucket, like a database."
        errorText={isSubmitted ? errorText : undefined}
      >
        <Input value={name} onChange={({ detail }) => setName(detail.value)} />
      </FormField>
    </FormModal>
  );
}
