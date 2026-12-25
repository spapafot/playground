import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useUserPool } from '../../cognito-queries';
import { applicationsPaths } from '../applications-paths';
import { useDeleteStyle, useStyles } from '../applications-queries';
import type { ManagedLoginStyle } from '../applications-types';
import { DeleteConfirmationModal } from '../../components/DeleteConfirmationModal';
import { ESSENTIALS_PLAN_TEXT } from '../../plan-options';
import { findSelectedRow } from '../../selected-row';
import { matchCountText } from '../../../../utils/match-count';

const RESOURCE_LABEL = 'styles';
const DESCRIPTION =
  'Create styles, assign them to your app clients, and serve a custom visual experience for ' +
  'your app authentication pages.';

function matchesStyle(style: ManagedLoginStyle, filteringText: string): boolean {
  const text = filteringText.trim().toLowerCase();
  return [style.managedLoginBrandingId, style.clientName, style.clientId].some((value) =>
    value.toLowerCase().includes(text),
  );
}

function DeleteStyleModal({
  poolId,
  style,
  onDismiss,
  onDeleted,
}: {
  poolId: string;
  style: ManagedLoginStyle;
  onDismiss: () => void;
  onDeleted: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteStyle = useDeleteStyle(poolId);

  function confirmDelete(): void {
    deleteStyle.mutate(style.managedLoginBrandingId, {
      onSuccess: () => {
        notify({ type: 'success', content: `Style ${style.managedLoginBrandingId} deleted.` });
        onDeleted();
      },
      onError: (error) => reportError(error, 'Failed to delete style'),
      onSettled: onDismiss,
    });
  }

  return (
    <DeleteConfirmationModal
      title="Delete style?"
      loading={deleteStyle.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      Delete the style <b>{style.managedLoginBrandingId}</b>? The managed login pages of{' '}
      {style.clientName} lose their custom branding.
    </DeleteConfirmationModal>
  );
}

/** Cognito has no style list; the API asks each app client for its style. */
export function StylesTable({ poolId }: { poolId: string }) {
  const navigate = useNavigate();
  const { data: styles, error, isPending, isFetching, refetch } = useStyles(poolId);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingStyle, setDeletingStyle] = useState<ManagedLoginStyle | null>(null);
  const isLite = useUserPool(poolId).data?.tier === 'LITE';
  const createPath = applicationsPaths.createStyle(poolId);
  const createButtonProps = {
    disabled: isLite,
    disabledReason: isLite ? ESSENTIALS_PLAN_TEXT : undefined,
    onClick: () => navigate(createPath),
  };

  const columnDefinitions: TableProps.ColumnDefinition<ManagedLoginStyle>[] = [
    {
      id: 'styleId',
      header: 'Style ID',
      cell: (style) => (
        <RouterLink href={applicationsPaths.style(poolId, style.managedLoginBrandingId)}>
          {style.managedLoginBrandingId}
        </RouterLink>
      ),
      isRowHeader: true,
    },
    {
      id: 'clientName',
      header: 'Assigned app client',
      cell: (style) => (
        <RouterLink href={applicationsPaths.appClient(poolId, style.clientId)}>
          {style.clientName}
        </RouterLink>
      ),
    },
  ];

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(styles ?? [], {
      filtering: {
        filteringFunction: matchesStyle,
        empty: (
          <EmptyState
            title="No styles"
            description="No styles to display."
            action={<Button {...createButtonProps}>Create a style</Button>}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="We can't find a match."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      selection: { trackBy: 'managedLoginBrandingId' },
    });
  const selectedStyle = findSelectedRow(
    styles,
    collectionProps.selectedItems,
    'managedLoginBrandingId',
  );

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel={RESOURCE_LABEL}
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columnDefinitions}
        variant="container"
        selectionType="single"
        trackBy="managedLoginBrandingId"
        loading={isPending}
        loadingText="Loading styles"
        ariaLabels={{
          selectionGroupLabel: 'Style selection',
          itemSelectionLabel: (_selection, style) => `Select ${style.managedLoginBrandingId}`,
          tableLabel: 'Styles',
        }}
        header={
          <Header
            variant="h2"
            counter={`(${styles?.length ?? 0})`}
            info={<InfoLink topic="Styles" />}
            description={DESCRIPTION}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh styles"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={!selectedStyle}
                  onClick={() => setDeletingStyle(selectedStyle ?? null)}
                >
                  Delete
                </Button>
                <Button variant="primary" {...createButtonProps}>
                  Create a style
                </Button>
              </SpaceBetween>
            }
          >
            Styles
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Search styles by ID, app client name, or app client ID"
            filteringAriaLabel="Search styles by ID, app client name, or app client ID"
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
      {deletingStyle && (
        <DeleteStyleModal
          poolId={poolId}
          style={deletingStyle}
          onDismiss={() => setDeletingStyle(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
