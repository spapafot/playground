import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState, type ReactNode } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { formatListDate, formatValue } from '../ec2-format';
import type { InstanceOption } from './load-balancer-types';
import { useInstanceOptions } from './load-balancers-queries';

function matches(instance: InstanceOption, text: string): boolean {
  const needle = text.trim().toLowerCase();
  if (!needle) return true;
  return [instance.instanceId, instance.name, instance.availabilityZone, instance.subnetId].some(
    (value) => value?.toLowerCase().includes(needle),
  );
}

interface InstanceTableProps {
  instances: readonly InstanceOption[];
  loading?: boolean;
  selectedIds: readonly string[];
  onSelectionChange: (instanceIds: string[]) => void;
  header: ReactNode;
  empty: ReactNode;
  /** Shows a text filter, for the pickers with many rows. */
  filterable?: boolean;
}

/** Instance ID, Name, State, Security groups, Zone, IPv4 addresses, Subnet ID, Launch time. */
export function InstanceTable({
  instances,
  loading,
  selectedIds,
  onSelectionChange,
  header,
  empty,
  filterable = false,
}: InstanceTableProps) {
  const [filterText, setFilterText] = useState('');
  const visible = instances.filter((instance) => matches(instance, filterText));
  return (
    <Table
      items={visible}
      trackBy="instanceId"
      selectionType="multi"
      selectedItems={instances.filter((instance) => selectedIds.includes(instance.instanceId))}
      onSelectionChange={({ detail }) =>
        onSelectionChange(detail.selectedItems.map((instance) => instance.instanceId))
      }
      loading={loading}
      loadingText="Loading instances"
      header={header}
      empty={empty}
      filter={
        filterable ? (
          <TextFilter
            filteringText={filterText}
            filteringPlaceholder="Filter instances"
            filteringAriaLabel="Filter instances"
            onChange={({ detail }) => setFilterText(detail.filteringText)}
          />
        ) : undefined
      }
      ariaLabels={{
        selectionGroupLabel: 'Instances selection',
        allItemsSelectionLabel: () => 'Select all instances',
        itemSelectionLabel: (_selection, instance) => `Select ${instance.instanceId}`,
      }}
      columnDefinitions={[
        {
          id: 'instanceId',
          header: 'Instance ID',
          cell: (instance) => instance.instanceId,
          isRowHeader: true,
        },
        { id: 'name', header: 'Name', cell: (instance) => formatValue(instance.name) },
        {
          id: 'state',
          header: 'State',
          cell: (instance) =>
            instance.state ? <Ec2StateIndicator state={instance.state} /> : formatValue(null),
        },
        {
          id: 'securityGroups',
          header: 'Security groups',
          cell: (instance) =>
            formatValue(instance.securityGroups.map((group) => group.groupName).join(', ')),
        },
        { id: 'zone', header: 'Zone', cell: (instance) => formatValue(instance.availabilityZone) },
        {
          id: 'privateIp',
          header: 'Private IPv4 address',
          cell: (instance) => formatValue(instance.privateIpAddress),
        },
        {
          id: 'publicIp',
          header: 'Public IPv4 address',
          cell: (instance) => formatValue(instance.publicIpAddress),
        },
        { id: 'subnetId', header: 'Subnet ID', cell: (instance) => formatValue(instance.subnetId) },
        {
          id: 'launchTime',
          header: 'Launch time',
          cell: (instance) => (instance.launchTime ? formatListDate(instance.launchTime) : '-'),
        },
      ]}
    />
  );
}

interface InstancePickerModalProps {
  title: string;
  /** Only this VPC's instances. */
  vpcId: string | null;
  /** Instances that are already chosen or registered. */
  excludeIds?: readonly string[];
  confirmLabel: string;
  loading?: boolean;
  /** Extra fields under the table, for example the port of the targets. */
  children?: ReactNode;
  onConfirm: (instanceIds: string[]) => void;
  onDismiss: () => void;
}

/** Picks running and stopped instances of a VPC, for Classic and target registration. */
export function InstancePickerModal({
  title,
  vpcId,
  excludeIds = [],
  confirmLabel,
  loading = false,
  children,
  onConfirm,
  onDismiss,
}: InstancePickerModalProps) {
  const instances = useInstanceOptions();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const available = (instances.data ?? []).filter(
    (instance) => instance.vpcId === vpcId && !excludeIds.includes(instance.instanceId),
  );

  return (
    <Modal
      visible
      size="max"
      header={title}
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
              disabled={selectedIds.length === 0}
              loading={loading}
              onClick={() => onConfirm(selectedIds)}
            >
              {confirmLabel}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <InstanceTable
          instances={available}
          loading={instances.isPending}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          filterable
          header={
            <Header counter={`(${available.length})`} variant="h3">
              Available instances
            </Header>
          }
          empty={
            <EmptyState
              title="No instances"
              description={
                instances.error
                  ? instances.error.message
                  : 'There are no running or stopped instances in this VPC.'
              }
            />
          }
        />
        {children}
      </SpaceBetween>
    </Modal>
  );
}
