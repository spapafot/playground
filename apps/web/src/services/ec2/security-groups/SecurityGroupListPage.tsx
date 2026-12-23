import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ApiError } from '../../../api/client';
import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { useReportError } from '../../../shell/notifications';
import { useSplitPanel } from '../../../shell/split-panel';
import { VpcLink } from '../../vpc/components/network-links';
import { ManageTagsModal } from '../components/ManageTagsModal';
import { useEc2Collection } from '../components/use-ec2-collection';
import { formatValue } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { DeleteSecurityGroupsModal } from './DeleteSecurityGroupsModal';
import { downloadTextFile } from '../../../utils/download-text-file';
import { useSaveNameTag, validateNameTag } from './name-tag';
import { SecurityGroupOverview } from './SecurityGroupDetails';
import { toGroupsCsv, toRulesCsv } from './security-group-csv';
import { copySecurityGroupPath, staleRulesPath } from './security-group-paths';
import { permissionEntriesLabel } from './security-group-rules';
import { useListRules, useSecurityGroup, useSecurityGroups } from './security-groups-queries';
import type { SecurityGroupSummary } from './security-group-types';

const GROUPS_FILE_NAME = 'security-groups.csv';
const RULES_FILE_NAME = 'security-group-rules.csv';
const CSV_TYPE = 'text/csv';

/** The split panel's content loads the group's rules. */
function SecurityGroupPanel({ groupId }: { groupId: string }) {
  const { data, error, isPending, refetch } = useSecurityGroup(groupId);
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="security group"
        onRetry={() => void refetch()}
      />
    );
  }
  if (isPending || !data) return <LoadingState text="Loading security group" />;
  return <SecurityGroupOverview group={data} onRefresh={() => void refetch()} />;
}

export function SecurityGroupListPage() {
  const navigate = useNavigate();
  const reportError = useReportError();
  const groups = useSecurityGroups();
  const listRules = useListRules();
  const saveName = useSaveNameTag('security-groups');
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [deletingGroups, setDeletingGroups] = useState<readonly SecurityGroupSummary[]>([]);
  const [taggingGroup, setTaggingGroup] = useState<SecurityGroupSummary | null>(null);
  const collection = useEc2Collection(groups.data, {
    filteringProperties: [
      {
        key: 'name',
        propertyLabel: 'Name',
        groupValuesLabel: 'Name values',
        operators: [':', '!:', '=', '!='],
      },
      {
        key: 'groupId',
        propertyLabel: 'Security group ID',
        groupValuesLabel: 'Security group ID values',
        operators: [':', '=', '!='],
      },
      {
        key: 'groupName',
        propertyLabel: 'Security group name',
        groupValuesLabel: 'Security group name values',
        operators: [':', '!:', '=', '!='],
      },
      {
        key: 'vpcId',
        propertyLabel: 'VPC ID',
        groupValuesLabel: 'VPC ID values',
        operators: ['=', '!='],
      },
      {
        key: 'description',
        propertyLabel: 'Description',
        groupValuesLabel: 'Description values',
        operators: [':', '!:'],
      },
      {
        key: 'ownerId',
        propertyLabel: 'Owner',
        groupValuesLabel: 'Owner values',
        operators: ['=', '!='],
      },
    ],
    filteringPlaceholder: 'Find security groups by attribute or tag',
    empty: (
      <EmptyState
        title="No security groups"
        description="You don't have any security groups in this Region."
        action={
          <Button onClick={() => navigate(ec2Paths.createSecurityGroup)}>
            Create security group
          </Button>
        }
      />
    ),
    trackBy: 'groupId',
    pageSize,
  });
  const selectedItems = collection.collectionProps.selectedItems ?? [];
  const selected = selectedItems.length === 1 ? selectedItems[0] : undefined;

  const splitPanel = useSplitPanel(
    selected
      ? {
          header: `${selected.groupId} - ${selected.groupName}`,
          content: <SecurityGroupPanel groupId={selected.groupId} />,
        }
      : {
          header:
            selectedItems.length > 1
              ? `${selectedItems.length} security groups selected`
              : 'Select a security group',
          content: (
            <Box color="text-status-inactive">
              {selectedItems.length > 1
                ? 'Select one security group to see its details.'
                : 'Select a security group above to see its details.'}
            </Box>
          ),
        },
  );

  function onAction(id: string): void {
    if (id === 'view' && selected) navigate(ec2Paths.securityGroup(selected.groupId));
    if (id === 'edit-inbound' && selected) navigate(ec2Paths.editInboundRules(selected.groupId));
    if (id === 'edit-outbound' && selected) navigate(ec2Paths.editOutboundRules(selected.groupId));
    if (id === 'copy' && selected) navigate(copySecurityGroupPath(selected.groupId));
    if (id === 'tags' && selected) setTaggingGroup(selected);
    if (id === 'stale') navigate(staleRulesPath(selected?.vpcId));
    if (id === 'delete') setDeletingGroups(selectedItems);
  }

  const exportedGroups = selectedItems.length > 0 ? selectedItems : (groups.data ?? []);

  function exportGroups(): void {
    downloadTextFile(GROUPS_FILE_NAME, toGroupsCsv(exportedGroups), CSV_TYPE);
  }

  function exportRules(): void {
    listRules.mutate(undefined, {
      onSuccess: (rules) =>
        downloadTextFile(RULES_FILE_NAME, toRulesCsv(exportedGroups, rules), CSV_TYPE),
      onError: (error) => reportError(error, 'Failed to export the security group rules'),
    });
  }

  const columns: TableProps.ColumnDefinition<SecurityGroupSummary>[] = [
    {
      id: 'name',
      header: 'Name',
      cell: (group) => formatValue(group.name),
      sortingField: 'name',
      editConfig: {
        ariaLabel: 'Name',
        editIconAriaLabel: 'editable',
        errorIconAriaLabel: 'Name error',
        validation: (_group, value) => validateNameTag(String(value ?? '')),
        editingCell: (group, { currentValue, setValue }) => (
          <Input
            autoFocus
            ariaLabel="Name"
            value={String(currentValue ?? group.name ?? '')}
            onChange={({ detail }) => setValue(detail.value)}
          />
        ),
      },
    },
    {
      id: 'groupId',
      header: 'Security group ID',
      cell: (group) => (
        <RouterLink href={ec2Paths.securityGroup(group.groupId)}>{group.groupId}</RouterLink>
      ),
      sortingField: 'groupId',
      isRowHeader: true,
    },
    {
      id: 'groupName',
      header: 'Security group name',
      cell: (group) => group.groupName,
      sortingField: 'groupName',
    },
    {
      id: 'vpcId',
      header: 'VPC ID',
      cell: (group) => <VpcLink vpcId={group.vpcId} />,
      sortingField: 'vpcId',
    },
    { id: 'description', header: 'Description', cell: (group) => formatValue(group.description) },
    { id: 'owner', header: 'Owner', cell: (group) => formatValue(group.ownerId) },
    {
      id: 'inbound',
      header: 'Inbound rules count',
      cell: (group) => permissionEntriesLabel(group.inboundRuleCount),
      sortingField: 'inboundRuleCount',
    },
    {
      id: 'outbound',
      header: 'Outbound rules count',
      cell: (group) => permissionEntriesLabel(group.outboundRuleCount),
      sortingField: 'outboundRuleCount',
    },
  ];

  const total = groups.data?.length ?? 0;

  return (
    <>
      {groups.error && (
        <ResourceErrorAlert
          error={groups.error}
          resourceLabel="security groups"
          onRetry={() => void groups.refetch()}
        />
      )}
      <Table
        {...collection.collectionProps}
        onSelectionChange={(event) => {
          collection.collectionProps.onSelectionChange?.(event);
          splitPanel.setOpen(true);
        }}
        items={collection.items}
        selectionType="multi"
        variant="full-page"
        loading={groups.isPending}
        loadingText="Loading security groups"
        columnDefinitions={columns}
        submitEdit={async (group, _column, value) => {
          try {
            await saveName.mutateAsync({
              resourceId: group.groupId,
              tags: group.tags,
              name: String(value ?? ''),
            });
          } catch (error) {
            if (error instanceof ApiError) reportError(error, 'Failed to save the name');
            throw error;
          }
        }}
        ariaLabels={{
          selectionGroupLabel: 'Security group selection',
          allItemsSelectionLabel: () => 'Select all security groups',
          itemSelectionLabel: (_selection, group) => `Select ${group.groupId}`,
          activateEditLabel: (_column, group) => `Edit Name of ${group.groupId}`,
          cancelEditLabel: () => 'Cancel editing Name',
          submitEditLabel: () => 'Save Name',
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={selectedItems.length > 0 ? `(${selectedItems.length}/${total})` : `(${total})`}
            info={<InfoLink topic="Security Groups" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh security groups"
                  loading={groups.isFetching && !groups.isPending}
                  onClick={() => void groups.refetch()}
                />
                <ButtonDropdown
                  items={[
                    { id: 'view', text: 'View details', disabled: !selected },
                    { id: 'edit-inbound', text: 'Edit inbound rules', disabled: !selected },
                    { id: 'edit-outbound', text: 'Edit outbound rules', disabled: !selected },
                    { id: 'tags', text: 'Manage tags', disabled: !selected },
                    { id: 'stale', text: 'Manage stale rules' },
                    { id: 'copy', text: 'Copy to new security group', disabled: !selected },
                    {
                      id: 'delete',
                      text: 'Delete security groups',
                      disabled: selectedItems.length === 0,
                    },
                  ]}
                  onItemClick={({ detail }) => onAction(detail.id)}
                >
                  Actions
                </ButtonDropdown>
                <ButtonDropdown
                  ariaLabel="More export options"
                  disabled={total === 0}
                  loading={listRules.isPending}
                  loadingText="Exporting"
                  mainAction={{ text: 'Export security groups to CSV', onClick: exportGroups }}
                  items={[
                    {
                      id: 'rules',
                      text: 'Export security groups inbound/outbound rules to CSV',
                    },
                  ]}
                  onItemClick={exportRules}
                />
                <Button variant="primary" onClick={() => navigate(ec2Paths.createSecurityGroup)}>
                  Create security group
                </Button>
              </SpaceBetween>
            }
          >
            Security Groups
          </Header>
        }
        filter={<PropertyFilter {...collection.propertyFilterProps} />}
        pagination={<Pagination {...collection.paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="security groups"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {taggingGroup && (
        <ManageTagsModal
          resourceId={taggingGroup.groupId}
          tags={taggingGroup.tags}
          invalidates={['security-groups']}
          onDismiss={() => setTaggingGroup(null)}
        />
      )}
      {deletingGroups.length > 0 && (
        <DeleteSecurityGroupsModal
          groups={deletingGroups}
          onDismiss={() => setDeletingGroups([])}
          onDeleted={(groupIds) =>
            collection.actions.setSelectedItems(
              selectedItems.filter((group) => !groupIds.includes(group.groupId)),
            )
          }
        />
      )}
    </>
  );
}
