import { useCollection } from '@cloudscape-design/collection-hooks';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import TokenGroup from '@cloudscape-design/components/token-group';
import { type FormEvent, useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { FormActions } from '../../../components/FormActions';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { formatValue } from '../../ec2/ec2-format';
import type { SaveSubnetAssociationsInput, SubnetSummary } from '../subnets/subnet-types';
import { useVpcSubnets } from '../subnets/subnets-queries';
import { hasSameEntries } from './list-edit';

const SUBNET_COLUMNS: TableProps.ColumnDefinition<SubnetSummary>[] = [
  { id: 'name', header: 'Name', cell: (subnet) => formatValue(subnet.name), sortingField: 'name' },
  {
    id: 'subnetId',
    header: 'Subnet ID',
    cell: (subnet) => subnet.subnetId,
    sortingField: 'subnetId',
    isRowHeader: true,
  },
  {
    id: 'cidrBlock',
    header: 'IPv4 CIDR',
    cell: (subnet) => formatValue(subnet.cidrBlock),
    sortingField: 'cidrBlock',
  },
];

interface SubnetAssociationsFormProps {
  vpcId: string | null;
  /** The subnets the resource has now. */
  associatedIds: readonly string[];
  /** Shows what each subnet uses today, next to its name, ID and range. */
  currentColumn: TableProps.ColumnDefinition<SubnetSummary>;
  /** Associated subnets that cannot be cleared here. */
  lockedIds?: readonly string[];
  isSaving: boolean;
  onSave: (input: SaveSubnetAssociationsInput) => void;
  /** Cancel, or a save without a change. */
  onClose: () => void;
}

/** "Edit subnet associations" of a route table or a network ACL: the VPC's subnets to pick. */
export function SubnetAssociationsForm({
  vpcId,
  associatedIds,
  currentColumn,
  lockedIds = [],
  isSaving,
  onSave,
  onClose,
}: SubnetAssociationsFormProps) {
  const subnets = useVpcSubnets(vpcId ?? undefined);
  // What the page showed when it opened: a reload in the background can bring another list
  const [previousIds] = useState<string[]>([...associatedIds]);
  const [selectedIds, setSelectedIds] = useState(previousIds);
  const collection = useCollection(subnets.data ?? [], {
    filtering: {
      empty: <EmptyState title="No subnets" description="This VPC has no subnets." />,
      noMatch: <EmptyState title="No matches" description="We can't find a match." />,
    },
    sorting: {},
  });
  const selectedItems = (subnets.data ?? []).filter((subnet) =>
    selectedIds.includes(subnet.subnetId),
  );

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (hasSameEntries(previousIds, selectedIds)) {
      onClose();
      return;
    }
    onSave({ subnetIds: selectedIds, previousSubnetIds: previousIds });
  }

  return (
    <form onSubmit={submit}>
      <Form
        actions={
          <FormActions
            submitLabel="Save associations"
            isSubmitting={isSaving}
            isSubmitDisabled={subnets.isPending}
            onCancel={onClose}
          />
        }
      >
        <SpaceBetween size="l">
          {subnets.error && (
            <ResourceErrorAlert
              error={subnets.error}
              resourceLabel="subnets"
              onRetry={() => void subnets.refetch()}
            />
          )}
          <Table
            {...collection.collectionProps}
            items={collection.items}
            trackBy="subnetId"
            selectionType="multi"
            selectedItems={selectedItems}
            isItemDisabled={(subnet) => lockedIds.includes(subnet.subnetId)}
            onSelectionChange={({ detail }) =>
              setSelectedIds(detail.selectedItems.map((subnet) => subnet.subnetId))
            }
            loading={subnets.isPending}
            loadingText="Loading subnets"
            columnDefinitions={[...SUBNET_COLUMNS, currentColumn]}
            ariaLabels={{
              selectionGroupLabel: 'Subnet selection',
              allItemsSelectionLabel: () => 'Select all subnets',
              itemSelectionLabel: (_selection, subnet) => `Select ${subnet.subnetId}`,
            }}
            header={
              <Header counter={`(${selectedIds.length}/${subnets.data?.length ?? 0})`}>
                Available subnets
              </Header>
            }
            filter={
              <TextFilter
                {...collection.filterProps}
                filteringPlaceholder="Filter subnet associations"
                filteringAriaLabel="Filter subnet associations"
              />
            }
          />
          <Container header={<Header variant="h2">Selected subnets</Header>}>
            {selectedIds.length === 0 ? (
              'No subnets selected.'
            ) : (
              <TokenGroup
                items={selectedIds.map((subnetId) => ({
                  label: subnetId,
                  dismissLabel: `Remove ${subnetId}`,
                  disabled: lockedIds.includes(subnetId),
                }))}
                onDismiss={({ detail }) =>
                  setSelectedIds((current) =>
                    current.filter((_subnetId, index) => index !== detail.itemIndex),
                  )
                }
              />
            )}
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
