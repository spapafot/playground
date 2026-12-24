import { useCollection } from '@cloudscape-design/collection-hooks';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import Pagination from '@cloudscape-design/components/pagination';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import type { ReactNode } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useKeyPrincipals } from '../kms-queries';
import type { KeyPrincipal } from '../kms-types';
import { matchCountText } from '../../../utils/match-count';

// The captured tables show 10 principals per page
const PAGE_SIZE = 10;
const PAGINATION_LABELS = {
  nextPageLabel: 'Next Page',
  previousPageLabel: 'Previous page',
  pageLabel: (pageNumber: number) => `Page ${pageNumber}`,
};

const COLUMNS: TableProps.ColumnDefinition<KeyPrincipal>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (principal) => principal.name,
    sortingField: 'name',
    isRowHeader: true,
  },
  { id: 'path', header: 'Path', cell: (principal) => principal.path, sortingField: 'path' },
  { id: 'type', header: 'Type', cell: (principal) => principal.type, sortingField: 'type' },
];

interface PrincipalsTableProps {
  /** "Key administrators" or "Key users". */
  title: string;
  description: ReactNode;
  helpUrl: string;
  helpAriaLabel: string;
  selectedArns: readonly string[];
  onChange: (arns: string[]) => void;
}

/** Steps 3 and 4: the IAM users and roles to name in the key policy. */
export function PrincipalsTable({
  title,
  description,
  helpUrl,
  helpAriaLabel,
  selectedArns,
  onChange,
}: PrincipalsTableProps) {
  const { data: principals, error, isPending, refetch } = useKeyPrincipals();
  const { items, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(principals ?? [], {
      filtering: {
        filteringFunction: (principal, text) =>
          principal.name.toLowerCase().includes(text.trim().toLowerCase()),
        empty: (
          <EmptyState
            title="No IAM users or roles"
            description="Create IAM users or roles to name them in the key policy."
          />
        ),
        noMatch: (
          <EmptyState title="No matches" description="No users or roles match the search." />
        ),
      },
      pagination: { pageSize: PAGE_SIZE },
      // No default sort: the API order (users, then roles) is the captured one
      sorting: {},
    });
  const selectedItems = (principals ?? []).filter((principal) =>
    selectedArns.includes(principal.arn),
  );

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="IAM users and roles"
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <Table
      {...collectionProps}
      items={items}
      columnDefinitions={COLUMNS}
      variant="container"
      selectionType="multi"
      trackBy="arn"
      selectedItems={selectedItems}
      onSelectionChange={({ detail }) =>
        onChange(detail.selectedItems.map((principal) => principal.arn))
      }
      loading={isPending}
      loadingText="Loading IAM users and roles"
      ariaLabels={{
        selectionGroupLabel: title,
        allItemsSelectionLabel: () => `${selectedItems.length} ${title} selected`,
        itemSelectionLabel: (selection, principal) =>
          selection.selectedItems.some((item) => item.arn === principal.arn)
            ? `${principal.name} is selected`
            : `${principal.name} is not selected`,
        tableLabel: title,
      }}
      header={
        <Header
          variant="h2"
          counter={`(${principals?.length ?? 0})`}
          description={
            <>
              {description}{' '}
              <Link external href={helpUrl} ariaLabel={helpAriaLabel}>
                Learn more
              </Link>
            </>
          }
        >
          {title}
        </Header>
      }
      filter={
        <TextFilter
          {...filterProps}
          filteringPlaceholder={`Search ${title}`}
          filteringAriaLabel={`Search ${title}`}
          countText={matchCountText(filteredItemsCount)}
        />
      }
      pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
    />
  );
}
