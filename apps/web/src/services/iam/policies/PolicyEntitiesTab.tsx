import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import Pagination from '@cloudscape-design/components/pagination';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { TableFilterRow } from '../components/TableFilterRow';
import { formatEntityType } from '../iam-format';
import { iamPaths } from '../iam-paths';
import {
  type BatchResult,
  type PolicyEntityRef,
  useAttachPolicyToEntities,
  useDetachPolicyFromEntities,
  useGroups,
  usePolicyEntities,
  useRoles,
  useUsers,
} from '../iam-queries';
import type { EntityType, PolicyEntity, PolicySummary, PrincipalKind } from '../iam-types';

const RESOURCE_LABEL = 'entities';
const ALL_ENTITY_TYPES = 'all';
const ENTITY_TYPE_OPTIONS = [
  { value: ALL_ENTITY_TYPES, label: 'All types' },
  { value: 'User', label: formatEntityType('User') },
  { value: 'Group', label: formatEntityType('Group') },
  { value: 'Role', label: formatEntityType('Role') },
];
const KIND_BY_ENTITY_TYPE: Record<EntityType, PrincipalKind> = {
  Role: 'role',
  User: 'user',
  Group: 'group',
};

interface EntityRow {
  name: string;
  type: EntityType;
}

function entityKey(entity: EntityRow): string {
  return `${entity.type}:${entity.name}`;
}

function toEntityRef(entity: EntityRow): PolicyEntityRef {
  return { kind: KIND_BY_ENTITY_TYPE[entity.type], name: entity.name };
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<EntityRow>[] = [
  {
    id: 'name',
    header: 'Entity name',
    cell: (entity) => (
      <RouterLink href={iamPaths.principal(KIND_BY_ENTITY_TYPE[entity.type], entity.name)}>
        {entity.name}
      </RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'type',
    header: 'Entity type',
    cell: (entity) => formatEntityType(entity.type),
    sortingField: 'type',
  },
];

function matchesEntity(entity: EntityRow, filteringText: string): boolean {
  return entity.name.toLowerCase().includes(filteringText.trim().toLowerCase());
}

function useBatchFeedback(policyName: string) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  return (verb: 'Attached' | 'Detached', result: BatchResult<PolicyEntityRef>) => {
    if (result.succeeded.length > 0) {
      const names = result.succeeded.map((entity) => entity.name).join(', ');
      const preposition = verb === 'Attached' ? 'to' : 'from';
      notify({ type: 'success', content: `${verb} ${policyName} ${preposition} ${names}.` });
    }
    for (const { item, error } of result.failures) {
      reportError(error, `Failed to update ${item.name}`);
    }
  };
}

interface AttachEntitiesModalProps {
  policy: PolicySummary;
  attachedKeys: ReadonlySet<string>;
  onDismiss: () => void;
}

/** "Attach" on the Entities attached tab (built without a capture). */
function AttachEntitiesModal({ policy, attachedKeys, onDismiss }: AttachEntitiesModalProps) {
  const roles = useRoles();
  const users = useUsers();
  const groups = useGroups();
  const attach = useAttachPolicyToEntities(policy.arn);
  const reportResult = useBatchFeedback(policy.policyName);
  const reportError = useReportError();
  const candidates: EntityRow[] = [
    ...(users.data ?? []).map((user): EntityRow => ({ name: user.userName, type: 'User' })),
    ...(groups.data ?? []).map((group): EntityRow => ({ name: group.groupName, type: 'Group' })),
    ...(roles.data ?? []).map((role): EntityRow => ({ name: role.roleName, type: 'Role' })),
  ].filter((entity) => !attachedKeys.has(entityKey(entity)));
  const isLoading = roles.isPending || users.isPending || groups.isPending;

  const { items, collectionProps, filterProps, paginationProps } = useCollection(candidates, {
    filtering: {
      filteringFunction: matchesEntity,
      empty: <EmptyState title="No resources" description="No entities to attach to." />,
      noMatch: <EmptyState title="No matches" description="We can't find a match." />,
    },
    pagination: { pageSize: DEFAULT_PAGE_SIZE },
    sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
    selection: { trackBy: entityKey },
  });
  const selected = collectionProps.selectedItems ?? [];

  function submit(): void {
    attach.mutate(selected.map(toEntityRef), {
      onSuccess: (result) => reportResult('Attached', result),
      onError: (error) => reportError(error, 'Failed to attach policy'),
      onSettled: onDismiss,
    });
  }

  return (
    <Modal
      visible
      size="large"
      header={`Attach ${policy.policyName}`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={selected.length === 0}
              loading={attach.isPending}
              onClick={submit}
            >
              Attach policy
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={COLUMN_DEFINITIONS}
        selectionType="multi"
        trackBy={entityKey}
        variant="embedded"
        loading={isLoading}
        loadingText="Loading entities"
        ariaLabels={{
          selectionGroupLabel: 'Entity selection',
          allItemsSelectionLabel: () => 'Select all entities',
          itemSelectionLabel: (_selection, entity) => `Select ${entity.name}`,
          tableLabel: 'Entities to attach to',
        }}
        header={<Header counter={`(${candidates.length})`}>IAM entities</Header>}
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Search"
            filteringAriaLabel="Search entities"
          />
        }
        pagination={<Pagination {...paginationProps} />}
      />
    </Modal>
  );
}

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
  const reportResult = useBatchFeedback(policy.policyName);
  const reportError = useReportError();

  function submit(): void {
    detach.mutate(entities.map(toEntityRef), {
      onSuccess: (result) => {
        reportResult('Detached', result);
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

function toRow(entity: PolicyEntity): EntityRow {
  return { name: entity.name, type: entity.type };
}

/** The "Attached as a permissions policy" table of the policy Entities attached tab. */
export function PolicyEntitiesTab({ policy }: { policy: PolicySummary }) {
  const { data: entities, error, isPending, refetch } = usePolicyEntities(policy.arn);
  const [typeFilter, setTypeFilter] = useState(ALL_ENTITY_TYPES);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [openModal, setOpenModal] = useState<'attach' | 'detach' | null>(null);
  const rows = (entities ?? []).map(toRow);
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
        columnDefinitions={COLUMN_DEFINITIONS}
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
                countText={`${filteredItemsCount ?? 0} matches`}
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
        <AttachEntitiesModal
          policy={policy}
          attachedKeys={new Set(rows.map(entityKey))}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal === 'detach' && (
        <DetachEntitiesModal
          policy={policy}
          entities={[...selected]}
          onDismiss={() => setOpenModal(null)}
          onDetached={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
