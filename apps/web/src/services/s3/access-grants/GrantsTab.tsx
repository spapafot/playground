import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { formatDateTime } from '../../../utils/format';
import { S3ResourceTable } from '../shared/S3ResourceTable';
import { accessGrantsPaths } from './access-grants-paths';
import { useAccessGrants } from './access-grants-queries';
import {
  formatGrantee,
  formatPermission,
  GRANTEE_TYPE_LABELS,
  SCOPE_MIN_WIDTH,
} from './access-grants-text';
import type { AccessGrant } from './access-grants-types';
import { DeleteGrantModal } from './AccessGrantsModals';
import { GrantsResourceTagsModal } from './GrantsResourceTagsModal';

type OpenModal = { kind: 'delete' | 'tags'; grant: AccessGrant } | null;

export function GrantsTab() {
  const navigate = useNavigate();
  const query = useAccessGrants();
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const openCreate = () => navigate(accessGrantsPaths.createGrant);

  return (
    <>
      <S3ResourceTable
        title="Grants"
        resourceLabel="grants"
        description="A grant gives one grantee access to a location, or to a part of it."
        query={query}
        itemKey={(grant) => grant.id}
        searchText={({ id, scope, granteeId }) => [id, scope, granteeId].join(' ')}
        filterPlaceholder="Find grants"
        emptyDescription="This instance doesn't have any grants."
        emptyAction={<Button onClick={openCreate}>Create grant</Button>}
        defaultSortingField="creationDate"
        isSortedDescending
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'delete', grant: selected })}
            >
              Delete
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'tags', grant: selected })}
            >
              Manage tags
            </Button>
            <Button variant="primary" onClick={openCreate}>
              Create grant
            </Button>
          </SpaceBetween>
        )}
        columnDefinitions={[
          { id: 'id', header: 'Grant ID', cell: ({ id }) => id, isRowHeader: true },
          {
            id: 'scope',
            header: 'Grant scope',
            cell: ({ scope }) => scope,
            sortingField: 'scope',
            // An S3 path breaks badly; the ARN and identifier columns can wrap instead
            minWidth: SCOPE_MIN_WIDTH,
          },
          {
            id: 'permission',
            header: 'Permission',
            cell: ({ permission }) => formatPermission(permission),
            sortingField: 'permission',
          },
          {
            id: 'granteeType',
            header: 'Grantee type',
            cell: ({ granteeType }) => GRANTEE_TYPE_LABELS[granteeType],
            sortingField: 'granteeType',
          },
          {
            id: 'granteeId',
            header: 'Grantee identifier',
            cell: ({ granteeId }) => formatGrantee(granteeId),
            sortingField: 'granteeId',
          },
          {
            id: 'creationDate',
            header: 'Creation date',
            cell: ({ creationDate }) => formatDateTime(creationDate),
            sortingField: 'creationDate',
          },
        ]}
      />
      {openModal?.kind === 'delete' && (
        <DeleteGrantModal grant={openModal.grant} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal?.kind === 'tags' && (
        <GrantsResourceTagsModal
          kind="grants"
          id={openModal.grant.id}
          onDismiss={() => setOpenModal(null)}
        />
      )}
    </>
  );
}
