import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { saveFailure } from '../../../api/use-loaded-state';
import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { FormModal } from '../../../components/FormModal';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { EncryptionSection } from '../shared/EncryptionSection';
import { PolicySection } from '../shared/PolicySection';
import { ResourceGuard } from '../shared/ResourceGuard';
import { ResourceTagsSection } from '../shared/ResourceTagsSection';
import { useTabParam } from '../shared/use-tab-param';
import { tableBucketPaths } from './table-buckets-paths';
import {
  useDeleteTablePolicy,
  useRenameTable,
  useSetTableTags,
  useTable,
} from './table-buckets-queries';
import { formatTableStorageClass, identifierError } from './table-buckets-text';
import type { TableDetail, TableId } from './table-buckets-types';
import { DeleteTableModal } from './TableBucketModals';
import { TableMaintenanceTab } from './TableMaintenanceTab';
import { TableManagementTab } from './TableManagementTab';

const TAB_IDS = ['properties', 'schema', 'management', 'maintenance', 'permissions'] as const;

function RenameTableModal({ id, onDismiss }: { id: TableId; onDismiss: () => void }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const renameTable = useRenameTable(id);
  const [name, setName] = useState(id.name);
  const errorText = identifierError('table', name);

  function submit(): void {
    if (errorText) return;
    renameTable.mutate(name, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully renamed table "${id.name}" to "${name}"`,
        });
        onDismiss();
        navigate(tableBucketPaths.table({ ...id, name }), { replace: true });
      },
    });
  }

  return (
    <FormModal
      size="large"
      header="Rename table"
      error={saveFailure(renameTable.error, 'Failed to rename table')}
      saving={renameTable.isPending}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <FormField label="Table name" errorText={errorText}>
        <Input value={name} onChange={({ detail }) => setName(detail.value)} />
      </FormField>
    </FormModal>
  );
}

function PropertiesTab({ table, id }: { table: TableDetail; id: TableId }) {
  const setTags = useSetTableTags(id);
  const { metadataLocation, warehouseLocation } = table;

  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Table overview</Header>}>
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Namespace', value: table.namespace },
            {
              label: 'Amazon Resource Name (ARN)',
              value: <CopyableValue label="Table ARN" value={table.arn} />,
            },
            {
              label: 'Format',
              value: table.format === 'ICEBERG' ? 'Apache Iceberg' : table.format,
            },
            {
              label: 'Warehouse location',
              value: warehouseLocation ? (
                <CopyableValue label="Warehouse location" value={warehouseLocation} />
              ) : (
                EMPTY_VALUE
              ),
            },
            { label: 'Creation date', value: formatDateTime(table.creationDate) },
            {
              label: 'Metadata location',
              value: metadataLocation ? (
                <CopyableValue label="Metadata location" value={metadataLocation} />
              ) : (
                EMPTY_VALUE
              ),
            },
            { label: 'Last modified', value: formatDateTime(table.lastModified) },
            { label: 'Storage class', value: formatTableStorageClass(table.storageClass) },
          ]}
        />
      </Container>
      <EncryptionSection
        title="Encryption"
        description="The encryption of a table can't be changed after it is created."
        encryption={table.encryption}
      />
      <ResourceTagsSection resourceType="table" tags={table.tags} mutation={setTags} />
    </SpaceBetween>
  );
}

function SchemaTab({ table }: { table: TableDetail }) {
  const columns = table.columns ?? [];

  return (
    <Table
      items={columns}
      trackBy="name"
      header={
        <Header
          variant="h2"
          counter={`(${columns.length})`}
          description="The columns of the table's current schema."
        >
          Schema
        </Header>
      }
      empty={
        <EmptyState
          title="No schema"
          description="The table has no columns yet. A query engine can set them."
        />
      }
      columnDefinitions={[
        { id: 'name', header: 'Column name', cell: ({ name }) => name, isRowHeader: true },
        { id: 'type', header: 'Type', cell: ({ type }) => type },
        {
          id: 'required',
          header: 'Required',
          cell: ({ isRequired }) => (isRequired ? 'Yes' : 'No'),
        },
      ]}
    />
  );
}

function PermissionsTab({ table, id }: { table: TableDetail; id: TableId }) {
  const deletePolicy = useDeleteTablePolicy(id);

  return (
    <PolicySection
      title="Table policy"
      description="The table policy, written in JSON, provides access to this table."
      policy={table.policy}
      editPath={tableBucketPaths.editTablePolicy(id)}
      deleteMutation={deletePolicy}
    />
  );
}

export function TablePage() {
  const { bucket: bucketName = '', namespace = '', table: name = '' } = useParams();
  const id = { bucketName, namespace, name };
  const navigate = useNavigate();
  const query = useTable(id);
  const { activeTabId, openTab } = useTabParam(TAB_IDS);
  const [openModal, setOpenModal] = useState<'rename' | 'delete' | null>(null);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            isNotFound(query.error) ? undefined : (
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={!query.data} onClick={() => setOpenModal('rename')}>
                  Rename
                </Button>
                <Button disabled={!query.data} onClick={() => setOpenModal('delete')}>
                  Delete
                </Button>
              </SpaceBetween>
            )
          }
        >
          {name}
        </Header>
      }
    >
      <ResourceGuard
        resourceType="table"
        resourceName={name}
        query={query}
        listPath={tableBucketPaths.bucket(bucketName)}
        listText={`View the tables of ${bucketName}`}
      >
        {(table) => (
          <Tabs
            ariaLabel="Table sections"
            activeTabId={activeTabId}
            onChange={({ detail }) => openTab(detail.activeTabId)}
            tabs={[
              {
                id: 'properties',
                label: 'Properties',
                content: <PropertiesTab table={table} id={id} />,
              },
              { id: 'schema', label: 'Schema', content: <SchemaTab table={table} /> },
              {
                id: 'management',
                label: 'Management',
                content: <TableManagementTab table={table} id={id} />,
              },
              {
                id: 'maintenance',
                label: 'Maintenance',
                content: <TableMaintenanceTab table={table} id={id} />,
              },
              {
                id: 'permissions',
                label: 'Permissions',
                content: <PermissionsTab table={table} id={id} />,
              },
            ]}
          />
        )}
      </ResourceGuard>
      {openModal === 'rename' && <RenameTableModal id={id} onDismiss={() => setOpenModal(null)} />}
      {openModal === 'delete' && (
        <DeleteTableModal
          id={id}
          onDismiss={() => setOpenModal(null)}
          onDeleted={() => navigate(tableBucketPaths.bucket(bucketName))}
        />
      )}
    </ContentLayout>
  );
}
