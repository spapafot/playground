import './s3-pages.css';

import { useCollection } from '@cloudscape-design/collection-hooks';
import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useMemo, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';

import { EmptyState } from '../../components/EmptyState';
import { FormActions } from '../../components/FormActions';
import { InfoLink } from '../../components/InfoLink';
import { RouterLink } from '../../components/RouterLink';
import { EMPTY_VALUE } from '../../config';
import { useNotifications } from '../../shell/notifications';
import { formatDateTime } from '../../utils/format';
import { ActionStatusView } from './components/ActionStatusView';
import { BucketGuard } from './components/BucketGuard';
import { ConfirmationContainer, isConfirmed } from './components/ConfirmationContainer';
import { ObjectNameCell } from './components/ObjectNameCell';
import { buildS3Uri, compareObjectNames, formatBytes, formatObjectType } from './s3-format';
import { s3Paths } from './s3-paths';
import { useDeleteObjects } from './s3-queries';
import type { DeleteObjectsInput, DeleteObjectsLocationState, ObjectRow } from './s3-types';
import { useBucketLocation } from './use-bucket-location';

const CONFIRMATION_TEXT = 'permanently delete';
const NAME_COLUMN_ID = 'name';

function readSelectedRows(state: unknown): ObjectRow[] {
  const rows = (state as DeleteObjectsLocationState | null)?.rows;
  return Array.isArray(rows) ? rows : [];
}

/** Files are deleted by key; folders by prefix, which removes everything under them. */
function toDeleteInput(rows: ObjectRow[]): DeleteObjectsInput {
  return {
    keys: rows.filter((row) => row.kind === 'file').map((row) => row.key),
    prefixes: rows.filter((row) => row.kind === 'folder').map((row) => row.key),
  };
}

function buildColumnDefinitions(bucketName: string): TableProps.ColumnDefinition<ObjectRow>[] {
  return [
    {
      id: NAME_COLUMN_ID,
      header: 'Name',
      cell: (row) => <ObjectNameCell bucketName={bucketName} row={row} />,
      sortingField: NAME_COLUMN_ID,
      sortingComparator: compareObjectNames,
      isRowHeader: true,
    },
    {
      id: 'type',
      header: 'Type',
      cell: (row) => (row.kind === 'folder' ? 'Folder' : formatObjectType(row.key)),
    },
    {
      id: 'lastModified',
      header: 'Last modified',
      cell: (row) => (row.kind === 'folder' ? EMPTY_VALUE : formatDateTime(row.lastModified)),
    },
    {
      id: 'size',
      header: 'Size',
      cell: (row) => (row.kind === 'folder' ? EMPTY_VALUE : formatBytes(row.size)),
    },
  ];
}

function matchesName(row: ObjectRow, filteringText: string): boolean {
  return row.name.toLowerCase().includes(filteringText.trim().toLowerCase());
}

function SpecifiedObjectsTable({ bucketName, rows }: { bucketName: string; rows: ObjectRow[] }) {
  const columnDefinitions = useMemo(() => buildColumnDefinitions(bucketName), [bucketName]);
  const { items, collectionProps, filterProps, filteredItemsCount } = useCollection(rows, {
    filtering: {
      filteringFunction: matchesName,
      noMatch: <EmptyState title="No matches" description="No objects match the filter." />,
    },
    sorting: {
      defaultState: {
        sortingColumn: { sortingField: NAME_COLUMN_ID, sortingComparator: compareObjectNames },
      },
    },
  });

  return (
    <Table
      {...collectionProps}
      items={items}
      columnDefinitions={columnDefinitions}
      variant="container"
      trackBy="key"
      ariaLabels={{ tableLabel: 'Specified objects' }}
      header={<Header variant="h2">Specified objects</Header>}
      filter={
        <TextFilter
          {...filterProps}
          filteringPlaceholder="Find objects by name"
          filteringAriaLabel="Find objects by name"
          countText={`${filteredItemsCount ?? 0} matches`}
        />
      }
    />
  );
}

interface DeleteObjectsContentProps {
  bucketName: string;
  prefix: string;
  rows: ObjectRow[];
}

function DeleteObjectsForm({ bucketName, prefix, rows }: DeleteObjectsContentProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const deleteObjects = useDeleteObjects(bucketName);
  const [typedText, setTypedText] = useState('');
  const folderHref = s3Paths.folder(bucketName, prefix);
  const canDelete = isConfirmed(typedText, CONFIRMATION_TEXT);

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (!canDelete) {
      return;
    }
    deleteObjects.mutate(toDeleteInput(rows), {
      onSuccess: () => notify({ type: 'success', content: 'Successfully deleted objects.' }),
      onError: () =>
        notify({
          type: 'error',
          header: 'Failed to delete objects',
          content: 'For more information, see the Summary.',
        }),
    });
  }

  if (deleteObjects.isSuccess || deleteObjects.isError) {
    return (
      <ContentLayout
        header={
          <Header
            variant="h1"
            actions={
              <Button variant="primary" onClick={() => navigate(folderHref)}>
                Close
              </Button>
            }
          >
            Delete objects: status
          </Header>
        }
      >
        <ActionStatusView
          source={<RouterLink href={folderHref}>{buildS3Uri(bucketName, prefix)}</RouterLink>}
          succeededCount={deleteObjects.data?.deletedCount ?? 0}
          failedCount={deleteObjects.isError ? rows.length : 0}
          errorMessage={deleteObjects.error?.message}
        />
      </ContentLayout>
    );
  }

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Delete objects" />}>
          Delete objects
        </Header>
      }
    >
      <form onSubmit={submit} noValidate>
        <Form
          actions={
            <FormActions
              submitLabel="Delete objects"
              isSubmitting={deleteObjects.isPending}
              isSubmitDisabled={!canDelete}
              onCancel={() => navigate(folderHref)}
            />
          }
        >
          <SpaceBetween size="l">
            <Alert type="warning">
              <ul className="s3-alert-list">
                <li>
                  If a folder is selected for deletion, all objects in the folder will be deleted,
                  and any new objects added while the delete action is in progress might also be
                  deleted. If an object is selected for deletion, any new objects with the same name
                  that are uploaded before the delete action is completed will also be deleted.
                </li>
                <li>Deleting the specified objects can&apos;t be undone.</li>
              </ul>
            </Alert>
            <SpecifiedObjectsTable bucketName={bucketName} rows={rows} />
            <ConfirmationContainer
              title="Permanently delete objects?"
              label={`To confirm this action, enter "${CONFIRMATION_TEXT}".`}
              expectedText={CONFIRMATION_TEXT}
              value={typedText}
              onChange={setTypedText}
            />
          </SpaceBetween>
        </Form>
      </form>
    </ContentLayout>
  );
}

export function DeleteObjectsPage() {
  const { bucketName, prefix } = useBucketLocation();
  const { state } = useLocation();
  const rows = readSelectedRows(state);

  // The selection travels in router state, which a reload or a pasted link does not carry.
  if (rows.length === 0) {
    return <Navigate to={s3Paths.folder(bucketName, prefix)} replace />;
  }

  return (
    <BucketGuard bucketName={bucketName}>
      {(bucket) => <DeleteObjectsForm bucketName={bucket.name} prefix={prefix} rows={rows} />}
    </BucketGuard>
  );
}
