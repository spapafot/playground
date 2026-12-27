import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { ResourceStateIndicator } from '../components/ResourceStateIndicator';
import { formatState } from '../lightsail-format';
import { lightsailPaths } from '../lightsail-paths';
import { matchCountText } from '../networking/networking-format';
import { AttachWebAddressModal } from './AttachWebAddressModal';
import { ClaimWebAddressModal } from './ClaimWebAddressModal';
import { CreateWebAddressModal } from './CreateWebAddressModal';
import { DetachWebAddressModal } from './DetachWebAddressModal';
import { WEB_ADDRESS_DOMAIN, webAddressBlockers } from './web-address-rules';
import { useDeleteWebAddress, useWebAddresses } from './web-addresses-queries';
import type { WebAddressSummary } from './web-addresses-types';

const TITLE = 'Lightsail web addresses';
const CONFIRMATION_TEXT = 'confirm';

type RowAction = 'create-child' | 'claim' | 'attach' | 'detach' | 'transfer' | 'delete';
type OpenDialog =
  { action: 'create' } | { action: RowAction; webAddress: WebAddressSummary } | null;

function rowActions(webAddress: WebAddressSummary): ButtonDropdownProps.Item[] {
  const createChild: ButtonDropdownProps.Item[] = webAddress.parentName
    ? []
    : [{ id: 'create-child', text: 'Create child web address' }];
  if (webAddress.state === 'IMPLICIT') {
    return [{ id: 'claim', text: 'Claim this web address' }, ...createChild];
  }
  const blockers = webAddressBlockers(webAddress);
  const item = (id: keyof typeof blockers, text: string): ButtonDropdownProps.Item => ({
    id,
    text,
    disabled: blockers[id] !== null,
    disabledReason: blockers[id] ?? undefined,
  });
  return [
    ...createChild,
    item('attach', 'Attach to a resource'),
    item('detach', 'Detach'),
    item('transfer', 'Transfer to another resource'),
    item('delete', 'Delete'),
  ];
}

function AttachedResource({ webAddress }: { webAddress: WebAddressSummary }) {
  const resource = webAddress.attachingResource ?? webAddress.attachedResource;
  if (!resource) return <>{EMPTY_VALUE}</>;
  return <RouterLink href={lightsailPaths.distribution(resource.name)}>{resource.name}</RouterLink>;
}

function DeleteWebAddressModal({
  webAddress,
  hasChildren,
  onDismiss,
}: {
  webAddress: WebAddressSummary;
  hasChildren: boolean;
  onDismiss: () => void;
}) {
  const deleteWebAddress = useDeleteWebAddress();
  const { notify } = useNotifications();
  const reportError = useReportError();

  function confirm(): void {
    deleteWebAddress.mutate(webAddress.name, {
      onSuccess: () =>
        notify({ type: 'success', content: `Deleted the web address ${webAddress.webAddress}.` }),
      onError: (error) => reportError(error, 'Failed to delete the web address'),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title="Delete web address"
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type "${CONFIRMATION_TEXT}" in the field.`}
      confirmLabel="Delete web address"
      loading={deleteWebAddress.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <strong>{webAddress.webAddress}</strong> is deleted for good.{' '}
      {hasChildren &&
        'Its child web addresses stay. While they exist, Lightsail holds the name for you, and you can claim it again.'}
    </TypedConfirmationModal>
  );
}

const searchedTexts = (webAddress: WebAddressSummary): (string | undefined)[] => [
  webAddress.webAddress,
  formatState(webAddress.state),
  webAddress.attachedResource?.name,
  webAddress.attachingResource?.name,
];

function matchesSearch(webAddress: WebAddressSummary, text: string): boolean {
  const needle = text.trim().toLowerCase();
  return searchedTexts(webAddress).some((value) => value?.toLowerCase().includes(needle));
}

const DATA_COLUMNS: TableProps.ColumnDefinition<WebAddressSummary>[] = [
  {
    id: 'webAddress',
    header: 'Lightsail web address',
    isRowHeader: true,
    sortingField: 'webAddress',
    cell: ({ webAddress }) => webAddress,
  },
  {
    id: 'state',
    header: 'Status',
    sortingField: 'state',
    cell: ({ state }) => <ResourceStateIndicator state={state} />,
  },
  {
    id: 'attachedResource',
    header: 'Attached resource',
    cell: (webAddress) => <AttachedResource webAddress={webAddress} />,
  },
  {
    id: 'createdAt',
    header: 'Creation date',
    sortingField: 'createdAt',
    cell: ({ createdAt }) => formatDateTime(createdAt),
  },
];

/**
 * Lightsail web addresses: the header and the empty table as captured. The rows with their menu
 * and every dialog are built without a capture. A child web address stands under its parent.
 */
export function WebAddressesPage() {
  const webAddresses = useWebAddresses();
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [collapsedNames, setCollapsedNames] = useState<ReadonlySet<string>>(new Set());
  const all = webAddresses.data ?? [];
  const closeDialog = () => setDialog(null);
  const openCreate = () => setDialog({ action: 'create' });

  const { items, collectionProps, filterProps, filteredItemsCount } = useCollection(all, {
    filtering: {
      filteringFunction: matchesSearch,
      empty: (
        <EmptyState
          title="No web addresses"
          description="Create a web address to get started."
          action={<Button onClick={openCreate}>Create web address</Button>}
        />
      ),
      noMatch: <EmptyState title="No matches" description="No web address matches the search." />,
    },
    sorting: { defaultState: { sortingColumn: { sortingField: 'webAddress' } } },
    expandableRows: { getId: ({ name }) => name, getParentId: ({ parentName }) => parentName },
  });

  // Every parent starts expanded, so that a new child is in sight
  const treeProps = collectionProps.expandableRows;
  const expandableRows = treeProps && {
    ...treeProps,
    expandedItems: all.filter(
      (item) => treeProps.isItemExpandable(item) && !collapsedNames.has(item.name),
    ),
    onExpandableItemToggle: ({
      detail,
    }: {
      detail: TableProps.ExpandableItemToggleDetail<WebAddressSummary>;
    }) =>
      setCollapsedNames((current) => {
        const next = new Set(current);
        if (detail.expanded) next.delete(detail.item.name);
        else next.add(detail.item.name);
        return next;
      }),
  };

  const columnDefinitions: TableProps.ColumnDefinition<WebAddressSummary>[] = [
    ...DATA_COLUMNS,
    {
      id: 'actions',
      header: 'Actions',
      cell: (webAddress) => (
        <ButtonDropdown
          variant="inline-icon"
          ariaLabel={`Actions for ${webAddress.webAddress}`}
          expandToViewport
          items={rowActions(webAddress)}
          onItemClick={({ detail }) => setDialog({ action: detail.id as RowAction, webAddress })}
        />
      ),
    },
  ];

  function renderDialog() {
    if (!dialog) return null;
    if (dialog.action === 'create') return <CreateWebAddressModal onDismiss={closeDialog} />;
    const { action, webAddress } = dialog;
    switch (action) {
      case 'create-child':
        return <CreateWebAddressModal parentName={webAddress.name} onDismiss={closeDialog} />;
      case 'claim':
        return <ClaimWebAddressModal webAddress={webAddress} onDismiss={closeDialog} />;
      case 'attach':
      case 'transfer':
        return (
          <AttachWebAddressModal
            webAddresses={all}
            name={webAddress.name}
            isTransfer={action === 'transfer'}
            onDismiss={closeDialog}
          />
        );
      case 'detach':
        return (
          <DetachWebAddressModal
            webAddresses={all}
            name={webAddress.name}
            onDismiss={closeDialog}
          />
        );
      case 'delete':
        return (
          <DeleteWebAddressModal
            webAddress={webAddress}
            hasChildren={all.some(({ parentName }) => parentName === webAddress.name)}
            onDismiss={closeDialog}
          />
        );
    }
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          counter={webAddresses.data ? `(${all.length})` : undefined}
          info={<InfoLink topic={TITLE} />}
          description={
            <>
              Lightsail web addresses are subdomains of{' '}
              <Box variant="strong" display="inline">
                {WEB_ADDRESS_DOMAIN}
              </Box>{' '}
              that are automatically configured for HTTPS traffic. Web addresses are free while they
              are attached to your Lightsail resources.
            </>
          }
          actions={
            <Button variant="primary" onClick={openCreate}>
              Create web address
            </Button>
          }
        >
          {TITLE}
        </Header>
      }
    >
      {webAddresses.error ? (
        <ResourceErrorAlert
          error={webAddresses.error}
          resourceLabel="web addresses"
          onRetry={() => void webAddresses.refetch()}
        />
      ) : (
        <Table
          {...collectionProps}
          expandableRows={expandableRows}
          items={items}
          trackBy="name"
          variant="borderless"
          loading={webAddresses.isPending}
          loadingText="Loading web addresses"
          ariaLabels={{
            tableLabel: 'Web addresses',
            expandButtonLabel: ({ webAddress }) => `Show the children of ${webAddress}`,
            collapseButtonLabel: ({ webAddress }) => `Hide the children of ${webAddress}`,
          }}
          columnDefinitions={columnDefinitions}
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Find web addresses"
              filteringAriaLabel="Find web addresses"
              countText={
                filterProps.filteringText ? matchCountText(filteredItemsCount ?? 0) : undefined
              }
            />
          }
        />
      )}
      {renderDialog()}
    </ContentLayout>
  );
}
