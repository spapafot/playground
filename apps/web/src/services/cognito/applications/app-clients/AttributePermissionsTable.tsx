import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useCollection } from '@cloudscape-design/collection-hooks';

import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useUserPool } from '../../cognito-queries';
import { applicationsPaths } from '../applications-paths';
import type { AppClientDetail } from '../applications-types';
import { permissionAttributes, permissionsFromDetail } from './attribute-permissions';
import { EditButton } from './EditButton';

const PAGE_SIZE = 10;

interface PermissionRow {
  name: string;
  read: string;
  write: string;
}

const COLUMNS: TableProps.ColumnDefinition<PermissionRow>[] = [
  { id: 'attribute', header: 'Attribute', cell: (row) => row.name, isRowHeader: true },
  { id: 'read', header: 'Read', cell: (row) => row.read },
  { id: 'write', header: 'Write', cell: (row) => row.write },
];

interface AttributePermissionsTableProps {
  poolId: string;
  appClient: AppClientDetail;
}

/** Built without a capture. */
export function AttributePermissionsTable({ poolId, appClient }: AttributePermissionsTableProps) {
  const { data: pool, error, isPending, refetch } = useUserPool(poolId);
  const attributes = permissionAttributes(pool?.schemaAttributes ?? []);
  const permissions = permissionsFromDetail(appClient, attributes);
  const rows = attributes.map(({ name }) => ({
    name,
    read: permissions.readAttributes.includes(name) ? 'Yes' : 'No',
    write: permissions.writeAttributes.includes(name) ? 'Yes' : 'No',
  }));
  const { items, collectionProps, paginationProps } = useCollection(rows, {
    pagination: { pageSize: PAGE_SIZE },
  });

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="user pool attributes"
        onRetry={() => void refetch()}
      />
    );
  }
  return (
    <Table
      {...collectionProps}
      items={items}
      columnDefinitions={COLUMNS}
      trackBy="name"
      loading={isPending}
      loadingText="Loading attributes"
      ariaLabels={{ tableLabel: 'Attribute read and write permissions' }}
      pagination={
        rows.length > PAGE_SIZE && (
          <Pagination
            {...paginationProps}
            ariaLabels={{
              nextPageLabel: 'Next page',
              previousPageLabel: 'Previous page',
              pageLabel: (page) => `Page ${page}`,
            }}
          />
        )
      }
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Attribute read and write permissions" />}
          description="The user attributes that this app client can read and write with a user's access token. ID tokens hold only readable attributes."
          actions={
            <EditButton
              href={applicationsPaths.editAttributePermissions(poolId, appClient.clientId)}
              label="Edit attribute permissions"
            />
          }
        >
          Attribute read and write permissions
        </Header>
      }
    />
  );
}
