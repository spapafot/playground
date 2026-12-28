import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { CopyableValue } from '../../../../../components/CopyableValue';
import { EmptyState } from '../../../../../components/EmptyState';
import { RouterLink } from '../../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../../../config';
import { useNotifications, useReportError } from '../../../../../shell/notifications';
import { matchCountText } from '../../../../../utils/match-count';
import { formatCognitoTimeAgo } from '../../../cognito-format';
import { useUserPool } from '../../../cognito-queries';
import { DeleteConfirmationModal } from '../../../components/DeleteConfirmationModal';
import { applicationsPaths } from '../../applications-paths';
import { useAppClient, useStyle, useUnassignAppClients } from '../../applications-queries';
import type { AssignedAppClient } from '../../applications-types';
import { loginPageUrl } from '../../login-urls';
import { AssignAppClientsModal } from './AssignAppClientsModal';

const RESOURCE_LABEL = 'app clients';
const SEARCH_LABEL = 'Search app clients by name or ID';

function nameOf({ clientId, clientName }: AssignedAppClient): string {
  return clientName ?? clientId;
}

/** One function for every render: the table finds the sorted column by it. */
function compareNames(one: AssignedAppClient, other: AssignedAppClient): number {
  return nameOf(one).localeCompare(nameOf(other));
}

/** The console links to the page; the emulator refuses requests that come from another site. */
function LoginPageCell({ poolId, clientId }: { poolId: string; clientId: string }) {
  const { data: pool } = useUserPool(poolId);
  const { data: appClient } = useAppClient(poolId, clientId);
  const url = pool && appClient ? loginPageUrl(pool, appClient) : null;
  if (!url) return <>{EMPTY_VALUE}</>;
  return (
    <CopyableValue label="Login page URL" value={url}>
      Login page URL
    </CopyableValue>
  );
}

function RemoveAppClientsModal({
  poolId,
  styleId,
  appClients,
  onDismiss,
}: {
  poolId: string;
  styleId: string;
  appClients: readonly AssignedAppClient[];
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const unassign = useUnassignAppClients(poolId, styleId);
  const names = appClients.map(nameOf).join(', ');

  function remove(): void {
    unassign.mutate(
      appClients.map(({ clientId }) => clientId),
      {
        onSuccess: () => notify({ type: 'success', content: `Style removed from ${names}.` }),
        onError: (error) => reportError(error, 'Failed to remove the style from the app clients'),
        onSettled: onDismiss,
      },
    );
  }

  return (
    <DeleteConfirmationModal
      title="Remove app clients?"
      confirmLabel="Remove"
      loading={unassign.isPending}
      onConfirm={remove}
      onDismiss={onDismiss}
    >
      The managed login pages of <b>{names}</b> lose this style. The app clients stay.
    </DeleteConfirmationModal>
  );
}

function columnsOf(poolId: string): TableProps.ColumnDefinition<AssignedAppClient>[] {
  return [
    {
      id: 'clientName',
      header: 'App client name',
      cell: (appClient) => (
        <RouterLink href={applicationsPaths.appClient(poolId, appClient.clientId)}>
          {nameOf(appClient)}
        </RouterLink>
      ),
      sortingComparator: compareNames,
      isRowHeader: true,
    },
    {
      id: 'clientId',
      header: 'App client ID',
      cell: ({ clientId }) => clientId,
      sortingField: 'clientId',
    },
    {
      id: 'loginPage',
      header: 'Login page',
      cell: ({ clientId }) => <LoginPageCell poolId={poolId} clientId={clientId} />,
    },
    {
      id: 'assignedDate',
      header: 'Date assigned',
      cell: ({ assignedDate }) => formatCognitoTimeAgo(assignedDate),
      sortingField: 'assignedDate',
    },
  ];
}

export function AssignedAppClientsTable({ poolId, styleId }: { poolId: string; styleId: string }) {
  const { data: style, isFetching, refetch } = useStyle(poolId, styleId);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [isAssigning, setIsAssigning] = useState(false);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [removed, setRemoved] = useState<readonly AssignedAppClient[]>([]);
  const appClients = style?.appClients ?? [];
  const columnDefinitions = columnsOf(poolId);
  const [nameColumn] = columnDefinitions;

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(appClients, {
      filtering: {
        filteringFunction: (appClient, filteringText) => {
          const text = filteringText.trim().toLowerCase();
          return [nameOf(appClient), appClient.clientId].some((value) =>
            value.toLowerCase().includes(text),
          );
        },
        empty: <EmptyState title="No app clients" description="No app client uses this style." />,
        noMatch: (
          <EmptyState
            title="No matches"
            description="We can't find a match."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: nameColumn && { defaultState: { sortingColumn: nameColumn } },
      selection: { trackBy: 'clientId' },
    });
  // The collection keeps rows that are gone since the last read
  const selected = appClients.filter(({ clientId }) =>
    collectionProps.selectedItems?.some((item) => item.clientId === clientId),
  );

  return (
    <>
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columnDefinitions}
        selectionType="multi"
        selectedItems={selected}
        trackBy="clientId"
        ariaLabels={{
          selectionGroupLabel: 'App client selection',
          allItemsSelectionLabel: () => 'Select all app clients',
          itemSelectionLabel: (_selection, appClient) => `Select ${nameOf(appClient)}`,
          tableLabel: 'Assigned app clients',
        }}
        header={
          <Header
            variant="h2"
            counter={
              selected.length > 0
                ? `(${selected.length}/${appClients.length})`
                : `(${appClients.length})`
            }
            description="App clients that use this style through their assigned user pool domain."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh assigned app clients"
                  loading={isFetching}
                  onClick={() => void refetch()}
                />
                <Button disabled={selected.length === 0} onClick={() => setRemoved(selected)}>
                  Remove
                </Button>
                <Button variant="primary" onClick={() => setIsAssigning(true)}>
                  Assign more app clients
                </Button>
              </SpaceBetween>
            }
          >
            Assigned app clients
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder={SEARCH_LABEL}
            filteringAriaLabel={SEARCH_LABEL}
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
          />
        }
      />
      {isAssigning && (
        <AssignAppClientsModal
          poolId={poolId}
          styleId={styleId}
          onDismiss={() => setIsAssigning(false)}
        />
      )}
      {removed.length > 0 && (
        <RemoveAppClientsModal
          poolId={poolId}
          styleId={styleId}
          appClients={removed}
          onDismiss={() => setRemoved([])}
        />
      )}
    </>
  );
}
