import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { describeFailure, useNotifications } from '../../../shell/notifications';
import { FormModal } from '../components/FormModal';
import { formatGiB, formatListDate, formatValue } from '../ec2-format';
import {
  ec2Paths,
  RECYCLE_BIN_SEARCH_PARAMS,
  RETENTION_RULES_TAB,
  type RecycleBinResourceType,
} from '../ec2-paths';
import type { RecycledResource, RetentionRule } from './recycle-bin-api';
import {
  appliesToLabel,
  formatDays,
  isRecycleBinResourceType,
  lockStateLabel,
  RESOURCE_TYPE_OPTIONS,
  RESOURCE_TYPES,
  ruleName,
  RuleStatus,
} from './recycle-bin-format';
import { useRecycledResources, useRestoreResource, useRetentionRules } from './recycle-bin-queries';
import { RetentionRuleActions } from './RetentionRuleActions';

const RESOURCES_TAB = 'resources';
const DEFAULT_RESOURCE_TYPE: RecycleBinResourceType = 'EBS_SNAPSHOT';

const RULE_COLUMNS: TableProps.ColumnDefinition<RetentionRule>[] = [
  {
    id: 'ruleId',
    header: 'Retention rule ID',
    cell: (rule) => (
      <RouterLink href={ec2Paths.retentionRule(rule.ruleId)}>{rule.ruleId}</RouterLink>
    ),
    sortingField: 'ruleId',
    isRowHeader: true,
  },
  { id: 'name', header: 'Name', cell: (rule) => formatValue(rule.name), sortingField: 'name' },
  {
    id: 'resourceType',
    header: 'Resource type',
    cell: (rule) => RESOURCE_TYPES[rule.resourceType].option,
    sortingField: 'resourceType',
  },
  { id: 'appliesTo', header: 'Applies to', cell: appliesToLabel },
  {
    id: 'retentionDays',
    header: 'Retention period',
    cell: (rule) => formatDays(rule.retentionDays),
    sortingField: 'retentionDays',
  },
  { id: 'lockState', header: 'Lock state', cell: lockStateLabel, sortingField: 'lockState' },
  { id: 'status', header: 'Status', cell: (rule) => <RuleStatus rule={rule} /> },
];

function RetentionRulesTab() {
  const navigate = useNavigate();
  const rules = useRetentionRules();
  const create = (variant?: 'primary') => (
    <Button variant={variant} onClick={() => navigate(ec2Paths.createRetentionRule)}>
      Create retention rule
    </Button>
  );
  return (
    <ResourceTable
      title="Retention rules"
      variant="container"
      query={rules}
      columnDefinitions={RULE_COLUMNS}
      getKey={(rule) => rule.ruleId}
      getName={ruleName}
      getSearchTexts={(rule) => [
        rule.ruleId,
        rule.name ?? '',
        rule.description ?? '',
        RESOURCE_TYPES[rule.resourceType].option,
      ]}
      emptyTitle="No retention rules"
      emptyDescription="Without a retention rule, a deleted resource is gone at once."
      emptyAction={create()}
      isSelectable
      renderActions={(selected) => (
        <SpaceBetween direction="horizontal" size="xs">
          <RetentionRuleActions rule={selected} />
          {create('primary')}
        </SpaceBetween>
      )}
    />
  );
}

type ResourceColumn = TableProps.ColumnDefinition<RecycledResource>;

const ID_COLUMN: ResourceColumn = {
  id: 'resourceId',
  header: 'Resource ID',
  cell: (item) => item.resourceId,
  // An ID stays on one line
  minWidth: 230,
  sortingField: 'resourceId',
  isRowHeader: true,
};
const DESCRIPTION_COLUMN: ResourceColumn = {
  id: 'description',
  header: 'Description',
  cell: (item) => formatValue(item.description),
};
const DATE_COLUMNS: ResourceColumn[] = [
  {
    id: 'enteredAt',
    header: 'Entered Recycle Bin',
    cell: (item) => formatListDate(item.enteredAt),
    sortingField: 'enteredAt',
  },
  {
    id: 'exitsAt',
    header: 'Deleted permanently',
    cell: (item) => formatListDate(item.exitsAt),
    sortingField: 'exitsAt',
  },
];

const RESOURCE_COLUMNS: Record<RecycleBinResourceType, ResourceColumn[]> = {
  EBS_SNAPSHOT: [
    ID_COLUMN,
    {
      id: 'volumeId',
      header: 'Volume ID',
      cell: (item) => formatValue(item.volumeId),
      minWidth: 230,
    },
    DESCRIPTION_COLUMN,
    ...DATE_COLUMNS,
  ],
  EC2_IMAGE: [
    ID_COLUMN,
    {
      id: 'name',
      header: 'AMI name',
      cell: (item) => formatValue(item.name),
      sortingField: 'name',
    },
    DESCRIPTION_COLUMN,
    ...DATE_COLUMNS,
  ],
  EBS_VOLUME: [
    ID_COLUMN,
    {
      id: 'size',
      header: 'Size',
      cell: (item) => formatGiB(item.sizeGiB),
      sortingField: 'sizeGiB',
    },
    ...DATE_COLUMNS,
  ],
};

function RecoverModal({
  resource,
  onDismiss,
}: {
  resource: RecycledResource;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const restore = useRestoreResource();
  const { singular, plural } = RESOURCE_TYPES[resource.resourceType];
  return (
    <FormModal
      header={`Recover ${singular}`}
      saveLabel="Recover"
      saving={restore.isPending}
      error={
        restore.error
          ? describeFailure(restore.error, `Failed to recover the ${singular}`)
          : undefined
      }
      onDismiss={onDismiss}
      onSave={() =>
        restore.mutate(resource, {
          onSuccess: () => {
            notify({ type: 'success', content: `Successfully recovered ${resource.resourceId}.` });
            onDismiss();
          },
        })
      }
    >
      Recover <b>{resource.resourceId}</b>? It goes back to your {plural} with the tags it had.
    </FormModal>
  );
}

function ResourcesTab() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedType = searchParams.get(RECYCLE_BIN_SEARCH_PARAMS.type);
  const resourceType = isRecycleBinResourceType(requestedType)
    ? requestedType
    : DEFAULT_RESOURCE_TYPE;
  const resources = useRecycledResources(resourceType);
  const [recovering, setRecovering] = useState<RecycledResource | null>(null);
  const { plural } = RESOURCE_TYPES[resourceType];
  return (
    <>
      <ResourceTable
        // The columns and the selection belong to one resource type
        key={resourceType}
        title="Resources"
        variant="container"
        query={resources}
        columnDefinitions={RESOURCE_COLUMNS[resourceType]}
        getKey={(resource) => resource.resourceId}
        getName={(resource) => resource.resourceId}
        getSearchTexts={(resource) => [
          resource.resourceId,
          resource.name ?? '',
          resource.description ?? '',
          resource.volumeId ?? '',
        ]}
        emptyTitle={`No ${plural} in the Recycle Bin`}
        emptyDescription={`Deleted ${plural} are kept here when a retention rule applies to them.`}
        isSelectable
        renderActions={(selected) => (
          <Button disabled={!selected} onClick={() => setRecovering(selected ?? null)}>
            Recover
          </Button>
        )}
        filters={
          <Select
            inlineLabelText="Resource type"
            options={RESOURCE_TYPE_OPTIONS}
            selectedOption={
              RESOURCE_TYPE_OPTIONS.find(({ value }) => value === resourceType) ?? null
            }
            onChange={({ detail }) =>
              setSearchParams({
                [RECYCLE_BIN_SEARCH_PARAMS.type]: detail.selectedOption.value ?? '',
              })
            }
          />
        }
      />
      {recovering && <RecoverModal resource={recovering} onDismiss={() => setRecovering(null)} />}
    </>
  );
}

/** The Recycle Bin: deleted resources that can come back, and the rules that keep them. */
export function RecycleBinPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab =
    searchParams.get(RECYCLE_BIN_SEARCH_PARAMS.tab) === RETENTION_RULES_TAB
      ? RETENTION_RULES_TAB
      : RESOURCES_TAB;
  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        info={<InfoLink topic="Recycle Bin" />}
        description="Recover snapshots, AMIs and volumes that were deleted while a retention rule applied to them."
      >
        Recycle Bin
      </Header>
      <Tabs
        ariaLabel="Recycle Bin"
        activeTabId={activeTab}
        onChange={({ detail }) =>
          setSearchParams(
            detail.activeTabId === RETENTION_RULES_TAB
              ? { [RECYCLE_BIN_SEARCH_PARAMS.tab]: RETENTION_RULES_TAB }
              : {},
          )
        }
        tabs={[
          { id: RESOURCES_TAB, label: 'Resources', content: <ResourcesTab /> },
          { id: RETENTION_RULES_TAB, label: 'Retention rules', content: <RetentionRulesTab /> },
        ]}
      />
    </SpaceBetween>
  );
}
