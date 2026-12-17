import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { useCopyText } from '../../../components/use-copy-text';
import { formatDateTime } from '../../../utils/format';
import { S3ResourceTable } from '../shared/S3ResourceTable';
import { tableBucketPaths } from './table-buckets-paths';
import { useTables } from './table-buckets-queries';
import type { TableId } from './table-buckets-types';
import { DeleteTableModal } from './TableBucketModals';

type OpenModal = { kind: 'delete'; id: TableId } | null;

export function TablesTab({ bucketName }: { bucketName: string }) {
  const navigate = useNavigate();
  const copyText = useCopyText();
  const query = useTables(bucketName);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const openCreate = () => navigate(tableBucketPaths.createTable(bucketName));

  return (
    <>
      <S3ResourceTable
        title="Tables"
        resourceLabel="tables"
        description="Tables are Apache Iceberg tables. Query engines read and write them."
        query={query}
        // Tables of two namespaces can share a name
        itemKey={(table) => `${table.namespace}.${table.name}`}
        filterPlaceholder="Find tables by namespace or name"
        emptyDescription="This table bucket doesn't have any tables."
        emptyAction={<Button onClick={openCreate}>Create table</Button>}
        defaultSortingField="name"
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              iconName="copy"
              disabled={!selected}
              onClick={() => void copyText('Table ARN', selected?.arn ?? '')}
            >
              Copy ARN
            </Button>
            <Button
              disabled={!selected}
              onClick={() =>
                selected &&
                setOpenModal({
                  kind: 'delete',
                  id: { bucketName, namespace: selected.namespace, name: selected.name },
                })
              }
            >
              Delete
            </Button>
            <Button variant="primary" onClick={openCreate}>
              Create table
            </Button>
          </SpaceBetween>
        )}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Name',
            cell: ({ namespace, name }) => (
              <RouterLink href={tableBucketPaths.table({ bucketName, namespace, name })}>
                {name}
              </RouterLink>
            ),
            sortingField: 'name',
            isRowHeader: true,
          },
          {
            id: 'namespace',
            header: 'Namespace',
            cell: ({ namespace }) => namespace,
            sortingField: 'namespace',
          },
          {
            id: 'creationDate',
            header: 'Creation date',
            cell: ({ creationDate }) => formatDateTime(creationDate),
            sortingField: 'creationDate',
          },
          {
            id: 'lastModified',
            header: 'Last modified',
            cell: ({ lastModified }) => formatDateTime(lastModified),
            sortingField: 'lastModified',
          },
        ]}
      />
      {openModal && <DeleteTableModal id={openModal.id} onDismiss={() => setOpenModal(null)} />}
    </>
  );
}
