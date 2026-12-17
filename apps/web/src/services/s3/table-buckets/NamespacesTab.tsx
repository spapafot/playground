import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { formatDateTime } from '../../../utils/format';
import { S3ResourceTable } from '../shared/S3ResourceTable';
import { useNamespaces } from './table-buckets-queries';
import { CreateNamespaceModal, DeleteNamespaceModal } from './TableBucketModals';

type OpenModal = { kind: 'create' } | { kind: 'delete'; name: string } | null;

export function NamespacesTab({ bucketName }: { bucketName: string }) {
  const query = useNamespaces(bucketName);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const openCreate = () => setOpenModal({ kind: 'create' });

  return (
    <>
      <S3ResourceTable
        title="Namespaces"
        resourceLabel="namespaces"
        description="Every table belongs to a namespace."
        query={query}
        itemKey={(namespace) => namespace.name}
        filterPlaceholder="Find namespaces by name"
        emptyDescription="This table bucket doesn't have any namespaces."
        emptyAction={<Button onClick={openCreate}>Create namespace</Button>}
        defaultSortingField="name"
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'delete', name: selected.name })}
            >
              Delete
            </Button>
            <Button variant="primary" onClick={openCreate}>
              Create namespace
            </Button>
          </SpaceBetween>
        )}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Name',
            cell: ({ name }) => name,
            sortingField: 'name',
            isRowHeader: true,
          },
          {
            id: 'creationDate',
            header: 'Creation date',
            cell: ({ creationDate }) => formatDateTime(creationDate),
            sortingField: 'creationDate',
          },
        ]}
      />
      {openModal?.kind === 'create' && (
        <CreateNamespaceModal bucketName={bucketName} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal?.kind === 'delete' && (
        <DeleteNamespaceModal
          bucketName={bucketName}
          name={openModal.name}
          onDismiss={() => setOpenModal(null)}
        />
      )}
    </>
  );
}
