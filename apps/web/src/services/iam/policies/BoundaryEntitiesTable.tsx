import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE } from '../../../components/TablePreferences';
import { ConfirmModal } from '../components/ConfirmModal';
import type { PolicySummary } from '../iam-types';
import { useBoundedEntities } from '../permissions-boundary/permissions-boundary-queries';
import {
  ChangeBoundaryModal,
  SetBoundaryEntitiesModal,
  useRemoveBoundaries,
} from './PolicyEntityModals';
import {
  entityColumns,
  useEntityLockedReason,
  entityKey,
  matchesEntity,
  toEntityRow,
  type EntityRow,
} from './policy-entity-rows';
import { matchCountText } from '../../../utils/match-count';

interface RemoveBoundariesModalProps {
  policyName: string;
  entities: EntityRow[];
  onDismiss: () => void;
  onRemoved: () => void;
}

function RemoveBoundariesModal({
  policyName,
  entities,
  onDismiss,
  onRemoved,
}: RemoveBoundariesModalProps) {
  const { remove, isPending } = useRemoveBoundaries({ entities, onRemoved });
  return (
    <ConfirmModal
      title="Remove permissions boundary?"
      confirmLabel="Remove boundary"
      loading={isPending}
      onConfirm={() => remove(onDismiss)}
      onDismiss={onDismiss}
    >
      Remove <b>{policyName}</b> as the permissions boundary of{' '}
      {entities.map((entity) => entity.name).join(', ')}? Their permissions policies then apply in
      full.
    </ConfirmModal>
  );
}

type OpenModal = { kind: 'set' } | { kind: 'remove' | 'change'; entities: EntityRow[] } | null;

/** "Attached as a permissions boundary" on the policy Entities attached tab. */
export function BoundaryEntitiesTable({ policy }: { policy: PolicySummary }) {
  const { data: entities, error, isPending, refetch } = useBoundedEntities(policy.arn);
  const lockedReasonOf = useEntityLockedReason();
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const rows = (entities ?? []).map(toEntityRow);

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(rows, {
      filtering: {
        filteringFunction: matchesEntity,
        empty: (
          <EmptyState
            title="No entities"
            description="Policy not set as a permissions boundary for any entity."
            action={
              <Button onClick={() => setOpenModal({ kind: 'set' })}>
                Set this policy as a permissions boundary
              </Button>
            }
          />
        ),
        noMatch: <EmptyState title="No matches" description="We can't find a match." />,
      },
      pagination: { pageSize: DEFAULT_PAGE_SIZE },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
      selection: { trackBy: entityKey },
    });
  const selected = collectionProps.selectedItems ?? [];

  return (
    <SpaceBetween size="s">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="permissions boundary entities"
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
          selectionGroupLabel: 'Boundary entity selection',
          allItemsSelectionLabel: () => 'Select all bounded entities',
          itemSelectionLabel: (_selection, entity) => `Select ${entity.name} boundary`,
          tableLabel: 'Attached as a permissions boundary',
        }}
        header={
          <Header
            counter={`(${rows.length})`}
            description="Use this policy as a permissions boundary to control the maximum permissions that an entity can have. This is an advanced feature used to delegate permissions management to others."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={selected.length === 0}
                  onClick={() => setOpenModal({ kind: 'remove', entities: [...selected] })}
                >
                  Remove boundary
                </Button>
                <Button onClick={() => setOpenModal({ kind: 'set' })}>Set boundary</Button>
                <Button
                  disabled={selected.length === 0}
                  onClick={() => setOpenModal({ kind: 'change', entities: [...selected] })}
                >
                  Change
                </Button>
              </SpaceBetween>
            }
          >
            Attached as a permissions boundary
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Search"
            filteringAriaLabel="Search bounded entities"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} />}
      />
      {openModal?.kind === 'set' && (
        <SetBoundaryEntitiesModal policy={policy} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal?.kind === 'change' && (
        <ChangeBoundaryModal
          policy={policy}
          entities={openModal.entities}
          onDismiss={() => setOpenModal(null)}
          onChanged={() => actions.setSelectedItems([])}
        />
      )}
      {openModal?.kind === 'remove' && (
        <RemoveBoundariesModal
          policyName={policy.policyName}
          entities={openModal.entities}
          onDismiss={() => setOpenModal(null)}
          onRemoved={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
