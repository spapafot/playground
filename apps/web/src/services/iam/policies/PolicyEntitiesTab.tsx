import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import Pagination from '@cloudscape-design/components/pagination';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { TableFilterRow } from '../components/TableFilterRow';
import { formatEntityType } from '../iam-format';
import { useDetachPolicyFromEntities, usePolicyEntities } from '../iam-queries';
import type { PolicySummary } from '../iam-types';
import { BoundaryEntitiesTable } from './BoundaryEntitiesTable';
import { AttachEntitiesModal } from './PolicyEntityModals';
import {
  entityColumns,
  useEntityLockedReason,
  entityKey,
  matchesEntity,
  toEntityRef,
  toEntityRow,
  type EntityRow,
} from './policy-entity-rows';
import { matchCountText } from '../../../utils/match-count';

const RESOURCE_LABEL = 'entities';
const ALL_ENTITY_TYPES = 'all';
const ENTITY_TYPE_OPTIONS = [
  { value: ALL_ENTITY_TYPES, label: 'All types' },
  { value: 'User', label: formatEntityType('User') },
  { value: 'Group', label: formatEntityType('Group') },
  { value: 'Role', label: formatEntityType('Role') },
];

interface DetachEntitiesModalProps {
  policy: PolicySummary;
  entities: EntityRow[];
  onDismiss: () => void;
  onDetached: () => void;
}

/** Built without a capture: confirms "Detach". */
function DetachEntitiesModal({
  policy,
  entities,
  onDismiss,
  onDetached,
}: DetachEntitiesModalProps) {
  const detach = useDetachPolicyFromEntities(policy.arn);
  const { notify } = useNotifications();
  const reportError = useReportError();

  function submit(): void {
    detach.mutate(entities.map(toEntityRef), {
      onSuccess: (result) => {
        if (result.succeeded.length > 0) {
          const names = result.succeeded.map((entity) => entity.name).join(', ');
          notify({ type: 'success', content: `Detached ${policy.policyName} from ${names}.` });
        }
        for (const { item, error } of result.failures) {
          reportError(error, `Failed to update ${item.name}`);
        }
        onDetached();
      },
      onError: (error) => reportError(error, 'Failed to detach policy'),
      onSettled: onDismiss,
    });
  }

  return (
    <Modal
      visible
      header="Detach policy?"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={detach.isPending} onClick={submit}>
              Detach
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      Detach <b>{policy.policyName}</b> from {entities.map((entity) => entity.name).join(', ')}?
      They lose the permissions it grants.
    </Modal>
  );
}

/** The policy Entities attached tab: as a permissions policy, then as a permissions boundary. */
export function PolicyEntitiesTab({ policy }: { policy: PolicySummary }) {
  const { data: entities, error, isPending, refetch } = usePolicyEntities(policy.arn);
  const lockedReasonOf = useEntityLockedReason();
  const [typeFilter, setTypeFilter] = useState(ALL_ENTITY_TYPES);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [openModal, setOpenModal] = useState<'attach' | 'detach' | null>(null);
  const rows = (entities ?? []).map(toEntityRow);
  const typedRows = rows.filter(
    (row) => typeFilter === ALL_ENTITY_TYPES || row.type === typeFilter,
  );

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(typedRows, {
      filtering: {
        filteringFunction: matchesEntity,
        empty: <EmptyState title="No resources" description="No entities attached." />,
        noMatch: (
          <EmptyState
            title="No matches"
            description="We can't find a match."
            action={
              <Button
                onClick={() => {
                  actions.setFiltering('');
                  setTypeFilter(ALL_ENTITY_TYPES);
                }}
              >
                Clear filters
              </Button>
            }
          />
        ),
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
      selection: { trackBy: entityKey },
    });
  const selected = collectionProps.selectedItems ?? [];
  const selectedTypeOption =
    ENTITY_TYPE_OPTIONS.find((option) => option.value === typeFilter) ?? null;

  return (
    <SpaceBetween size="s">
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
        columnDefinitions={entityColumns(lockedReasonOf)}
        isItemDisabled={(entity) => lockedReasonOf(entity) !== undefined}
        selectionType="multi"
        trackBy={entityKey}
        variant="container"
        resizableColumns
        loading={isPending}
        loadingText="Loading entities"
        ariaLabels={{
          selectionGroupLabel: 'Entity selection',
          allItemsSelectionLabel: () => 'Select all attached entities',
          itemSelectionLabel: (_selection, entity) => `Select ${entity.name}`,
          tableLabel: 'Attached as a permissions policy',
        }}
        header={
          <Header
            counter={`(${rows.length})`}
            description="To grant permissions to an entity, attach a permissions policy to it."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button onClick={() => setOpenModal('attach')}>Attach</Button>
                <Button disabled={selected.length === 0} onClick={() => setOpenModal('detach')}>
                  Detach
                </Button>
              </SpaceBetween>
            }
          >
            Attached as a permissions policy
          </Header>
        }
        filter={
          <TableFilterRow
            search={
              <TextFilter
                {...filterProps}
                filteringPlaceholder="Search"
                filteringAriaLabel="Search attached entities"
                countText={matchCountText(filteredItemsCount)}
              />
            }
            select={
              <FormField label="Filter by Entity type">
                <Select
                  selectedOption={selectedTypeOption}
                  options={ENTITY_TYPE_OPTIONS}
                  ariaLabel="Filter by Entity type"
                  onChange={({ detail }) =>
                    setTypeFilter(detail.selectedOption.value ?? ALL_ENTITY_TYPES)
                  }
                />
              </FormField>
            }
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
      {openModal === 'attach' && (
        <AttachEntitiesModal policy={policy} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal === 'detach' && (
        <DetachEntitiesModal
          policy={policy}
          entities={[...selected]}
          onDismiss={() => setOpenModal(null)}
          onDetached={() => actions.setSelectedItems([])}
        />
      )}
      <BoundaryEntitiesTable policy={policy} />
    </SpaceBetween>
  );
}
