import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { useEc2Collection } from '../components/use-ec2-collection';
import { formatValue, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { instanceLabel } from '../instances/instance-rules';
import { useInstances } from '../instances/instances-queries';
import type { InstanceSummary } from '../instances/instances-types';
import { useDeletePlacementGroup, usePlacementGroups } from './placement-groups-queries';
import type { PlacementGroupSummary } from './placement-group-types';

function formatTags(group: PlacementGroupSummary): string {
  if (group.tags.length === 0) return MISSING_VALUE;
  return group.tags.map((tag) => `${tag.key} = ${tag.value}`).join(', ');
}

interface DeletePlacementGroupModalProps {
  group: PlacementGroupSummary;
  onDismiss: () => void;
  onDeleted: () => void;
}

function DeletePlacementGroupModal({
  group,
  onDismiss,
  onDeleted,
}: DeletePlacementGroupModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteGroup = useDeletePlacementGroup();
  const usesGroup = (instance: InstanceSummary) =>
    instance.placementGroupName === group.groupName && instance.state !== 'terminated';
  // Read again while an instance uses the group: it can be terminated or moved in another tab
  const instances = useInstances(usesGroup);
  const usedBy = (instances.data ?? []).filter(usesGroup);

  function confirm(): void {
    deleteGroup.mutate(group.groupName, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully deleted placement group ${group.groupName}`,
        });
        onDeleted();
      },
      onError: (error) => reportError(error, `Failed to delete placement group ${group.groupName}`),
      onSettled: onDismiss,
    });
  }

  return (
    <Modal
      visible
      header="Delete placement group"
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
              loading={deleteGroup.isPending}
              disabled={instances.isPending || usedBy.length > 0}
              onClick={confirm}
            >
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <div>
          Are you sure that you want to delete the placement group <b>{group.groupName}</b>?
        </div>
        {usedBy.length > 0 && (
          <Alert type="warning">
            Instances use this placement group: {usedBy.map(instanceLabel).join(', ')}. EC2 only
            deletes it after you move these instances to another placement or terminate them.
          </Alert>
        )}
        {instances.error && (
          <Alert type="warning">
            The instances could not be loaded, so some may still use this placement group.
          </Alert>
        )}
      </SpaceBetween>
    </Modal>
  );
}

export function PlacementGroupListPage() {
  const navigate = useNavigate();
  const groups = usePlacementGroups();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [deletingGroup, setDeletingGroup] = useState<PlacementGroupSummary | null>(null);
  const collection = useEc2Collection(groups.data, {
    filteringProperties: [
      {
        key: 'groupName',
        propertyLabel: 'Group name',
        groupValuesLabel: 'Group name values',
        operators: [':', '!:', '=', '!='],
      },
      {
        key: 'groupId',
        propertyLabel: 'Group ID',
        groupValuesLabel: 'Group ID values',
        operators: [':', '='],
      },
      {
        key: 'strategy',
        propertyLabel: 'Strategy',
        groupValuesLabel: 'Strategy values',
        operators: ['=', '!='],
      },
      {
        key: 'state',
        propertyLabel: 'State',
        groupValuesLabel: 'State values',
        operators: ['=', '!='],
      },
    ],
    filteringPlaceholder: 'Filter placement groups',
    empty: (
      <EmptyState
        title="No placement groups"
        description="You don't have any placement groups in this Region."
        action={
          <Button onClick={() => navigate(ec2Paths.createPlacementGroup)}>
            Create placement group
          </Button>
        }
      />
    ),
    trackBy: 'groupId',
    pageSize,
    defaultSorting: { sortingColumn: { sortingField: 'groupName' } },
  });
  const selected = collection.collectionProps.selectedItems?.[0];
  const total = groups.data?.length ?? 0;

  return (
    <>
      {groups.error && (
        <ResourceErrorAlert
          error={groups.error}
          resourceLabel="placement groups"
          onRetry={() => void groups.refetch()}
        />
      )}
      <Table
        {...collection.collectionProps}
        items={collection.items}
        selectionType="single"
        variant="full-page"
        loading={groups.isPending}
        loadingText="Loading placement groups"
        ariaLabels={{
          selectionGroupLabel: 'Placement group selection',
          itemSelectionLabel: (_selection, group) => `Select ${group.groupName}`,
        }}
        columnDefinitions={[
          {
            id: 'groupName',
            header: 'Group name',
            cell: (group) => group.groupName,
            sortingField: 'groupName',
            isRowHeader: true,
          },
          {
            id: 'groupId',
            header: 'Group ID',
            cell: (group) => group.groupId,
            sortingField: 'groupId',
          },
          {
            id: 'strategy',
            header: 'Strategy',
            cell: (group) => formatValue(group.strategy),
            sortingField: 'strategy',
          },
          {
            id: 'partitions',
            header: 'Partitions',
            cell: (group) => formatValue(group.partitionCount),
          },
          {
            id: 'spreadLevel',
            header: 'Spread level',
            cell: (group) => formatValue(group.spreadLevel),
          },
          {
            id: 'parentGroupId',
            header: 'Parent group ID',
            cell: (group) => formatValue(group.parentGroupId),
          },
          {
            id: 'state',
            header: 'State',
            cell: (group) =>
              group.state ? <Ec2StateIndicator state={group.state} /> : MISSING_VALUE,
          },
          { id: 'arn', header: 'Group ARN', cell: (group) => formatValue(group.groupArn) },
          { id: 'tags', header: 'Tags', cell: formatTags },
        ]}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={`(${total})`}
            info={<InfoLink topic="Placement groups" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh placement groups"
                  loading={groups.isFetching && !groups.isPending}
                  onClick={() => void groups.refetch()}
                />
                <ButtonDropdown
                  items={[{ id: 'delete', text: 'Delete placement group', disabled: !selected }]}
                  onItemClick={() => setDeletingGroup(selected ?? null)}
                >
                  Actions
                </ButtonDropdown>
                <Button variant="primary" onClick={() => navigate(ec2Paths.createPlacementGroup)}>
                  Create placement group
                </Button>
              </SpaceBetween>
            }
          >
            Placement groups
          </Header>
        }
        filter={<PropertyFilter {...collection.propertyFilterProps} />}
        pagination={<Pagination {...collection.paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="placement groups"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {deletingGroup && (
        <DeletePlacementGroupModal
          group={deletingGroup}
          onDismiss={() => setDeletingGroup(null)}
          onDeleted={() => collection.actions.setSelectedItems([])}
        />
      )}
    </>
  );
}
