import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import ContentLayout from '@cloudscape-design/components/content-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { formatUtcOffset, guardrailStatus } from '../safeguards-format';
import { safeguardsPaths } from '../safeguards-paths';
import { useGuardrails } from '../safeguards-queries';
import type { GuardrailSummary } from '../safeguards-types';
import { DeleteGuardrailModal } from './DeleteGuardrailModal';
import { matchCountText } from '../../../../utils/match-count';
import { selectedRows } from '../../selected-rows';

const CREATE_LABEL = 'Create guardrail';

const OVERVIEW_COLUMNS = [
  {
    title: 'Create a guardrail',
    text: 'Create a guardrail by configuring as many filters as you need.',
  },
  {
    title: 'Test a guardrail',
    text: 'Test the guardrail with different inputs to assess the guardrail’s performance. Refine the guardrail until it matches your needs.',
  },
  {
    title: 'Deploy a guardrail',
    text: 'Create a version of the guardrail to produce a snapshot that you can deploy during model inference or by attaching it to an agent.',
  },
];

function columnDefinitions(): TableProps.ColumnDefinition<GuardrailSummary>[] {
  const offset = formatUtcOffset();
  return [
    {
      id: 'name',
      header: 'Name',
      cell: (guardrail) => (
        <RouterLink href={safeguardsPaths.guardrail(guardrail.id)}>{guardrail.name}</RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (guardrail) => {
        const status = guardrailStatus(guardrail.status);
        return <StatusIndicator type={status.type}>{status.label}</StatusIndicator>;
      },
      sortingField: 'status',
    },
    {
      id: 'description',
      header: 'Description',
      cell: (guardrail) => guardrail.description ?? EMPTY_VALUE,
    },
    {
      id: 'createdAt',
      header: `Creation time (UTC${offset})`,
      cell: (guardrail) => formatDateTime(guardrail.createdAt),
      sortingField: 'createdAt',
    },
    {
      id: 'updatedAt',
      header: `Last edited (UTC${offset})`,
      cell: (guardrail) => formatDateTime(guardrail.updatedAt),
      sortingField: 'updatedAt',
    },
  ];
}

function matchesGuardrail(guardrail: GuardrailSummary, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [guardrail.name, guardrail.id, guardrail.description ?? ''].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

function Overview() {
  return (
    <ExpandableSection variant="container" defaultExpanded headerText="Overview">
      <ColumnLayout columns={3} variant="text-grid">
        {OVERVIEW_COLUMNS.map((column) => (
          <SpaceBetween key={column.title} size="xs">
            <Box fontWeight="bold">{column.title}</Box>
            <Box variant="p">{column.text}</Box>
          </SpaceBetween>
        ))}
      </ColumnLayout>
    </ExpandableSection>
  );
}

/** Guardrails, from admin/bedrock/03-guardrails.html; the enforcement sections are left out. */
export function GuardrailsListPage() {
  const navigate = useNavigate();
  const { data: guardrails, error, isPending, refetch } = useGuardrails();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [deleting, setDeleting] = useState<GuardrailSummary | null>(null);

  function openCreateForm(): void {
    navigate(safeguardsPaths.createGuardrail);
  }

  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } =
    useCollection(guardrails ?? [], {
      filtering: {
        filteringFunction: matchesGuardrail,
        empty: (
          <EmptyState
            title="No guardrails"
            description="No guardrails to display"
            action={<Button onClick={openCreateForm}>{CREATE_LABEL}</Button>}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No guardrail matches the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      sorting: {
        defaultState: { sortingColumn: { sortingField: 'createdAt' }, isDescending: true },
      },
      pagination: { pageSize },
      selection: { trackBy: 'id' },
    });

  const [selected] = selectedRows(guardrails, collectionProps.selectedItems, ({ id }) => id);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="Amazon Bedrock Guardrails are used to implement application-specific safeguards based on your use cases and responsible AI policies."
        >
          Guardrails
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Overview />
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="guardrails"
            onRetry={() => void refetch()}
          />
        )}
        <Table
          {...collectionProps}
          items={items}
          columnDefinitions={columnDefinitions()}
          selectionType="single"
          trackBy="id"
          loading={isPending}
          loadingText="Loading guardrails"
          resizableColumns
          ariaLabels={{
            selectionGroupLabel: 'Guardrail selection',
            itemSelectionLabel: (_selection, guardrail) => `Select ${guardrail.name}`,
            tableLabel: 'Guardrails Table',
          }}
          header={
            <Header
              counter={`(${guardrails?.length ?? 0})`}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    disabled={!selected}
                    onClick={() => selected && navigate(safeguardsPaths.editGuardrail(selected.id))}
                  >
                    Edit
                  </Button>
                  <Button disabled={!selected} onClick={() => selected && setDeleting(selected)}>
                    Delete
                  </Button>
                  <Button variant="primary" onClick={openCreateForm}>
                    {CREATE_LABEL}
                  </Button>
                </SpaceBetween>
              }
            >
              Guardrails
            </Header>
          }
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Find guardrail"
              filteringAriaLabel="Find guardrail"
              countText={matchCountText(filteredItemsCount)}
            />
          }
          pagination={<Pagination {...paginationProps} />}
          preferences={
            <TablePreferences
              pageSize={pageSize}
              resourceLabel="guardrails"
              onPageSizeChange={setPageSize}
            />
          }
        />
      </SpaceBetween>
      {deleting && (
        <DeleteGuardrailModal
          guardrail={deleting}
          onDismiss={() => setDeleting(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </ContentLayout>
  );
}
