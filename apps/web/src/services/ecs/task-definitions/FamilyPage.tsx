import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { formatDateTime } from '../../../utils/format';
import { ecsPaths } from '../ecs-paths';
import { CreateRevisionDropdown, DeployDropdown } from './action-dropdowns';
import { DeleteRevisionsModal, DeregisterModal } from './RevisionModals';
import { formatRevisionName } from './task-definitions-format';
import { useRevisions, type RevisionReference } from './task-definitions-queries';
import type { FamilyStatusFilter, TaskDefinitionRevision } from './task-definitions-types';

type ModalKind = 'deregister' | 'delete';
// The dialogs hold the chosen revisions: the refreshed list changes or drops their rows
type OpenModal = { kind: ModalKind; revisions: RevisionReference[] } | null;

const STATUS_OPTIONS: { value: FamilyStatusFilter; label: string }[] = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
  { value: 'ALL', label: 'All' },
];

function matchesStatus(revision: TaskDefinitionRevision, status: FamilyStatusFilter): boolean {
  return status === 'ALL' || revision.status === status;
}

/** The revisions of one family (built without a capture), newest first. */
export function FamilyPage() {
  const { family = '' } = useParams();
  const revisions = useRevisions(family);
  const [status, setStatus] = useState<FamilyStatusFilter>('ACTIVE');
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const shown = (revisions.data ?? []).filter((revision) => matchesStatus(revision, status));

  const columnDefinitions: TableProps.ColumnDefinition<TaskDefinitionRevision>[] = [
    {
      id: 'revision',
      header: 'Task definition: revision',
      cell: (item) => (
        <RouterLink href={ecsPaths.revision(family, item.revision)}>
          {formatRevisionName(family, item.revision)}
        </RouterLink>
      ),
      sortingField: 'revision',
      isRowHeader: true,
    },
    { id: 'status', header: 'Status', cell: (item) => item.status },
    {
      id: 'registeredAt',
      header: 'Created at',
      cell: (item) => formatDateTime(item.registeredAt),
      sortingField: 'registeredAt',
    },
  ];

  const { items, actions, collectionProps, paginationProps } = useCollection(shown, {
    filtering: {
      empty: <EmptyState title="No revisions" description="No revisions to display." />,
    },
    pagination: { pageSize },
    sorting: {
      defaultState: { sortingColumn: { sortingField: 'revision' }, isDescending: true },
    },
    selection: { trackBy: 'revision', keepSelection: true },
  });

  if (isNotFound(revisions.error)) {
    return (
      <NotFoundState
        title="Task definition not found"
        message={`The task definition family ${family} does not exist.`}
        backHref={ecsPaths.taskDefinitions}
        backText="View task definitions"
      />
    );
  }

  const selected = collectionProps.selectedItems ?? [];
  const references: RevisionReference[] = selected.map((item) => ({
    family,
    revision: item.revision,
  }));
  const single = selected.length === 1 ? selected[0] : undefined;
  const canDeregister = selected.length > 0 && selected.every((item) => item.status === 'ACTIVE');
  const canDelete = selected.length > 0 && selected.every((item) => item.status === 'INACTIVE');

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Task definition" />}>
          {family}
        </Header>
      }
    >
      <SpaceBetween size="m">
        {revisions.error && (
          <ResourceErrorAlert
            error={revisions.error}
            resourceLabel="revisions"
            onRetry={() => void revisions.refetch()}
          />
        )}
        <Table
          {...collectionProps}
          items={items}
          columnDefinitions={columnDefinitions}
          resizableColumns
          selectionType="multi"
          trackBy="revision"
          loading={revisions.isPending}
          loadingText="Loading revisions"
          enableKeyboardNavigation
          ariaLabels={{
            selectionGroupLabel: 'Revision selection',
            allItemsSelectionLabel: () => 'Select all revisions',
            itemSelectionLabel: (_selection, item) =>
              `Select ${formatRevisionName(family, item.revision)}`,
            tableLabel: 'Revisions',
          }}
          header={
            <Header
              counter={`(${shown.length})`}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh revisions"
                    loading={revisions.isFetching && !revisions.isPending}
                    onClick={() => void revisions.refetch()}
                  />
                  <DeployDropdown
                    revision={
                      single?.status === 'ACTIVE' ? { family, revision: single.revision } : null
                    }
                    disabledReason={single ? 'Only an active revision can be deployed.' : undefined}
                  />
                  <ButtonDropdown
                    disabled={selected.length === 0}
                    items={[
                      {
                        id: 'deregister',
                        text: 'Deregister',
                        disabled: !canDeregister,
                        disabledReason: 'Choose active revisions only.',
                      },
                      {
                        id: 'delete',
                        text: 'Delete',
                        disabled: !canDelete,
                        disabledReason: 'Deregister the revision before you delete it.',
                      },
                    ]}
                    onItemClick={({ detail }) =>
                      setOpenModal({ kind: detail.id as ModalKind, revisions: references })
                    }
                  >
                    Actions
                  </ButtonDropdown>
                  <CreateRevisionDropdown
                    variant="primary"
                    revision={single ? { family, revision: single.revision } : null}
                  />
                </SpaceBetween>
              }
            >
              Revisions
            </Header>
          }
          filter={
            <Select
              inlineLabelText="Filter status"
              selectedOption={STATUS_OPTIONS.find((option) => option.value === status) ?? null}
              options={STATUS_OPTIONS}
              onChange={({ detail }) => {
                setStatus(detail.selectedOption.value as FamilyStatusFilter);
                actions.setSelectedItems([]);
              }}
            />
          }
          pagination={<Pagination {...paginationProps} />}
          preferences={
            <TablePreferences
              pageSize={pageSize}
              resourceLabel="revisions"
              onPageSizeChange={setPageSize}
            />
          }
        />
        {openModal?.kind === 'deregister' && (
          <DeregisterModal
            revisions={openModal.revisions}
            onDismiss={() => setOpenModal(null)}
            onDone={() => actions.setSelectedItems([])}
          />
        )}
        {openModal?.kind === 'delete' && (
          <DeleteRevisionsModal
            revisions={openModal.revisions}
            onDismiss={() => setOpenModal(null)}
            onDone={() => actions.setSelectedItems([])}
          />
        )}
      </SpaceBetween>
    </ContentLayout>
  );
}
