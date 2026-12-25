import { useCollection } from '@cloudscape-design/collection-hooks';
import Alert from '@cloudscape-design/components/alert';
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
import { DEFAULT_PAGE_SIZE } from '../../../../components/TablePreferences';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { applicationsPaths } from '../applications-paths';
import { useDeleteTerms, useTerms } from '../applications-queries';
import type { TermsDocument } from '../applications-types';
import { DeleteConfirmationModal } from '../../components/DeleteConfirmationModal';
import { findSelectedRow } from '../../selected-row';
import { termsTitle } from './terms-options';
import { matchCountText } from '../../../../utils/match-count';

const DESCRIPTION =
  'Configure your managed login pages with links to end-user consent documents. Managed login ' +
  'displays links to these documents on the sign-up page of your app client. Each terms ' +
  'document configuration includes descriptive text and the URL of your document.';

interface TermsRow extends TermsDocument {
  title: string;
  /** The client name, or its ID once the client is gone. */
  assignedClient: string;
}

function toRow(terms: TermsDocument): TermsRow {
  return {
    ...terms,
    title: termsTitle(terms.termsName),
    assignedClient: terms.clientName ?? terms.clientId,
  };
}

function DeleteTermsModal({
  poolId,
  terms,
  onDismiss,
  onDeleted,
}: {
  poolId: string;
  terms: TermsRow;
  onDismiss: () => void;
  onDeleted: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteTerms = useDeleteTerms(poolId);

  function confirmDelete(): void {
    deleteTerms.mutate(terms.termsId, {
      onSuccess: () => {
        notify({ type: 'success', content: `Terms document ${terms.termsId} deleted.` });
        onDeleted();
      },
      onError: (error) => reportError(error, 'Failed to delete terms document'),
      onSettled: onDismiss,
    });
  }

  return (
    <DeleteConfirmationModal
      title="Delete terms document?"
      loading={deleteTerms.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      Delete the {terms.title} document <b>{terms.termsId}</b> of {terms.assignedClient}? The
      sign-up page of the app client stops linking to it.
    </DeleteConfirmationModal>
  );
}

export function TermsTable({ poolId }: { poolId: string }) {
  const navigate = useNavigate();
  const { data: terms, error, isPending, isFetching, refetch } = useTerms(poolId);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingTerms, setDeletingTerms] = useState<TermsRow | null>(null);
  const createPath = applicationsPaths.createTerms(poolId);
  const rows = (terms ?? []).map(toRow);

  const columnDefinitions: TableProps.ColumnDefinition<TermsRow>[] = [
    {
      id: 'termsId',
      header: 'ID',
      cell: (row) => row.termsId,
      sortingField: 'termsId',
      isRowHeader: true,
    },
    { id: 'title', header: 'Title', cell: (row) => row.title, sortingField: 'title' },
    {
      id: 'assignedClient',
      header: 'Assigned app client',
      cell: (row) =>
        row.clientName ? (
          <RouterLink href={applicationsPaths.appClient(poolId, row.clientId)}>
            {row.clientName}
          </RouterLink>
        ) : (
          row.clientId
        ),
      sortingField: 'assignedClient',
    },
  ];

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(rows, {
      filtering: {
        filteringFunction: (row, text) =>
          row.termsId.toLowerCase().includes(text.trim().toLowerCase()),
        empty: (
          <EmptyState
            title="No terms documents"
            description="No terms documents to display."
            action={<Button onClick={() => navigate(createPath)}>Create terms document</Button>}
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
      pagination: { pageSize: DEFAULT_PAGE_SIZE },
      sorting: { defaultState: { sortingColumn: { sortingField: 'assignedClient' } } },
      selection: { trackBy: 'termsId' },
    });
  const selectedTerms = findSelectedRow(rows, collectionProps.selectedItems, 'termsId');

  return (
    <SpaceBetween size="m">
      <Alert type="info" header="All terms documents required">
        To set up managed login to display links to your terms documents, specify one each of the{' '}
        <b>Terms of use</b> and <b>Privacy policy</b> documents for your app client. If one or fewer
        terms documents are provided, managed login doesn&apos;t display these consent documents in
        managed login.
      </Alert>
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="terms documents"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columnDefinitions}
        variant="container"
        selectionType="single"
        trackBy="termsId"
        loading={isPending}
        loadingText="Loading terms documents"
        ariaLabels={{
          selectionGroupLabel: 'Terms document selection',
          itemSelectionLabel: (_selection, row) => `Select ${row.termsId}`,
          tableLabel: 'Terms documents',
        }}
        header={
          <Header
            variant="h2"
            counter={`(${terms?.length ?? 0})`}
            info={<InfoLink topic="Terms documents" />}
            description={DESCRIPTION}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh terms documents table"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={!selectedTerms}
                  onClick={() => setDeletingTerms(selectedTerms ?? null)}
                >
                  Delete
                </Button>
                <Button variant="primary" onClick={() => navigate(createPath)}>
                  Create terms document
                </Button>
              </SpaceBetween>
            }
          >
            Terms documents - new
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Search terms documents by ID"
            filteringAriaLabel="Search terms documents by ID"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} />}
      />
      {deletingTerms && (
        <DeleteTermsModal
          poolId={poolId}
          terms={deletingTerms}
          onDismiss={() => setDeletingTerms(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
