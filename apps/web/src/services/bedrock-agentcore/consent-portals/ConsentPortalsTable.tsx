import Button from '@cloudscape-design/components/button';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { GatewayLink } from '../components/ReferenceLink';
import { StatusCell } from '../identity-memory/components/StatusCell';
import { isSettling, NO_CHANGE_WHILE_SETTLING, toolStatus } from '../tools/tools-format';
import { PORTAL_LIMITATION } from './consent-portal-form';
import { consentPortalPaths } from './consent-portals-paths';
import { useConsentPortals, useDeleteConsentPortal } from './consent-portals-queries';
import type { ConsentPortalSummary } from './consent-portals-types';

// The widths together fill a window of 1440 pixels. In a narrower one the table scrolls, where
// equal columns would break an address or a date into five lines and more.
const DATE_WIDTH = 180;
const COLUMNS: TableProps.ColumnDefinition<ConsentPortalSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ id, name }) => <RouterLink href={consentPortalPaths.portal(id)}>{name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
    width: 140,
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({ status }) => <StatusCell status={toolStatus(status)} />,
    sortingField: 'status',
    width: 120,
  },
  {
    id: 'gateway',
    header: 'Gateway',
    cell: ({ gatewayId }) => (gatewayId ? <GatewayLink id={gatewayId} /> : EMPTY_VALUE),
    sortingField: 'gatewayId',
    width: 140,
  },
  {
    id: 'url',
    header: 'Consent portal URL',
    cell: ({ url }) =>
      url ? (
        <Link external href={url}>
          {url}
        </Link>
      ) : (
        EMPTY_VALUE
      ),
    sortingField: 'url',
    width: 265,
  },
  {
    id: 'updatedAt',
    header: 'Last updated',
    cell: ({ updatedAt }) => formatDateTime(updatedAt),
    sortingField: 'updatedAt',
    width: DATE_WIDTH,
  },
  {
    id: 'createdAt',
    header: 'Created date',
    cell: ({ createdAt }) => formatDateTime(createdAt),
    sortingField: 'createdAt',
    width: DATE_WIDTH,
  },
];

/** From 10-outbound-auth.html, where the list is empty. */
export function ConsentPortalsTable() {
  const navigate = useNavigate();
  const deletePortal = useDeleteConsentPortal();
  const [deleting, setDeleting] = useState<ConsentPortalSummary | null>(null);
  return (
    <>
      <ResourceTable
        title="Consent portals"
        description={`A managed hosted page where end users grant OAuth consent to the third-party providers a gateway uses. Create one only when a gateway uses 3-legged OAuth (3LO) that requires user consent, not for API key or 2-legged OAuth (2LO) authentication. ${PORTAL_LIMITATION}`}
        variant="container"
        query={useConsentPortals()}
        columnDefinitions={COLUMNS}
        getKey={({ id }) => id}
        getName={({ name }) => name}
        getSearchTexts={({ name, gatewayId, url }) => [name, gatewayId ?? '', url ?? '']}
        emptyTitle="No consent portals."
        emptyDescription=""
        defaultSorting={{ columnId: 'createdAt', isDescending: true }}
        isSelectable
        renderActions={(selected) => {
          const isBusy = selected !== undefined && isSettling(selected.status);
          const disabledReason = isBusy ? NO_CHANGE_WHILE_SETTLING : undefined;
          return (
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={!selected || isBusy}
                disabledReason={disabledReason}
                ariaLabel="Delete consent portal"
                onClick={() => selected && setDeleting(selected)}
              >
                Delete
              </Button>
              <Button
                disabled={!selected || isBusy}
                disabledReason={disabledReason}
                ariaLabel="Edit consent portal"
                onClick={() => selected && navigate(consentPortalPaths.editPortal(selected.id))}
              >
                Edit
              </Button>
              <Button onClick={() => navigate(consentPortalPaths.createPortal)}>
                Create portal
              </Button>
            </SpaceBetween>
          );
        }}
      />
      {deleting && (
        <DeleteResourceModal
          resourceType="consent portal"
          name={deleting.name}
          deletion={deletePortal}
          variables={deleting.id}
          onDismiss={() => setDeleting(null)}
        />
      )}
    </>
  );
}
