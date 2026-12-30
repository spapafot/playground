import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { orEmpty } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import { useAccessControls } from '../cloudfront-queries';
import type { OriginAccessControl } from '../cloudfront-types';
import { ORIGIN_TYPE_LABELS } from './access-control-form';
import { CreateAccessControlModal } from './CreateAccessControlModal';
import { DeleteAccessControlModal } from './DeleteAccessControlModal';
import { EditAccessControlModal } from './EditAccessControlModal';

const COLUMNS: TableProps.ColumnDefinition<OriginAccessControl>[] = [
  {
    id: 'id',
    header: 'ID',
    cell: ({ id }) => <RouterLink href={cloudFrontPaths.accessControl(id)}>{id}</RouterLink>,
    sortingField: 'id',
    isRowHeader: true,
  },
  {
    id: 'name',
    header: 'Name',
    cell: ({ name }) => name,
    sortingField: 'name',
    minWidth: 180,
  },
  {
    id: 'originType',
    header: 'Origin type',
    cell: ({ originType }) => ORIGIN_TYPE_LABELS[originType] ?? originType,
    sortingField: 'originType',
  },
  {
    id: 'description',
    header: 'Description',
    cell: ({ description }) => orEmpty(description),
    sortingField: 'description',
    minWidth: 180,
  },
];

type Dialog = { kind: 'create' } | { kind: 'edit' | 'delete'; control: OriginAccessControl };

export function OriginAccessPage() {
  const navigate = useNavigate();
  const query = useAccessControls();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);
  const createButton = (variant: 'primary' | 'normal') => (
    <Button variant={variant} onClick={() => setDialog({ kind: 'create' })}>
      Create control setting
    </Button>
  );

  return (
    <ContentLayout header={<Header variant="h1">Origin access</Header>}>
      <ResourceTable
        variant="container"
        title="Origin access controls"
        info={<InfoLink topic="Origin access controls" />}
        query={query}
        columnDefinitions={COLUMNS}
        defaultSorting={{ columnId: 'name', isDescending: false }}
        getKey={({ id }) => id}
        getName={({ name }) => name}
        getSearchTexts={({ id, name, description }) => [id, name, description]}
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() => selected && navigate(cloudFrontPaths.accessControl(selected.id))}
            >
              View details
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setDialog({ kind: 'edit', control: selected })}
            >
              Edit
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setDialog({ kind: 'delete', control: selected })}
            >
              Delete
            </Button>
            {createButton('primary')}
          </SpaceBetween>
        )}
        emptyTitle="No origin access controls"
        emptyDescription="You don't have any origin access controls."
        emptyAction={createButton('normal')}
      />
      {dialog?.kind === 'create' && <CreateAccessControlModal onDismiss={close} />}
      {dialog?.kind === 'edit' && (
        <EditAccessControlModal id={dialog.control.id} onDismiss={close} />
      )}
      {dialog?.kind === 'delete' && (
        <DeleteAccessControlModal control={dialog.control} onDismiss={close} />
      )}
    </ContentLayout>
  );
}
