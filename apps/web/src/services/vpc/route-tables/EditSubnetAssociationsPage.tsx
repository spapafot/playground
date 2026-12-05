import { useCollection } from '@cloudscape-design/collection-hooks';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import TokenGroup from '@cloudscape-design/components/token-group';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatValue } from '../../ec2/ec2-format';
import { isMissingResource } from '../components/missing-resource';
import { useVpcSubnets } from '../subnets/subnets-queries';
import type { SubnetSummary } from '../subnets/subnet-types';
import { formatIdWithName } from '../vpc-format';
import { vpcPaths } from '../vpc-paths';
import type { RouteTableDetail } from './route-table-types';
import { useRouteTable, useSaveSubnetAssociations } from './route-tables-queries';

const COLUMNS: TableProps.ColumnDefinition<SubnetSummary>[] = [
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
  {
    id: 'routeTableId',
    header: 'Route table ID',
    cell: (subnet) => formatIdWithName(subnet.routeTableId, subnet.routeTableName),
  },
];

function AssociationsForm({ routeTable }: { routeTable: RouteTableDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const subnets = useVpcSubnets(routeTable.vpcId ?? undefined);
  const save = useSaveSubnetAssociations(routeTable.routeTableId);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    routeTable.subnetAssociations.map((association) => association.subnetId),
  );
  const detailsPath = vpcPaths.routeTable(routeTable.routeTableId, 'subnet-associations');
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
    save.mutate(selectedIds, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `You have successfully updated subnet associations for ${routeTable.routeTableId}.`,
        });
        navigate(detailsPath);
      },
      onError: (error) => reportError(error, 'Failed to update subnet associations'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Edit subnet associations</Header>}
        actions={
          <FormActions
            submitLabel="Save associations"
            isSubmitting={save.isPending}
            isSubmitDisabled={subnets.isPending}
            onCancel={() => navigate(detailsPath)}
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
            onSelectionChange={({ detail }) =>
              setSelectedIds(detail.selectedItems.map((subnet) => subnet.subnetId))
            }
            loading={subnets.isPending}
            loadingText="Loading subnets"
            columnDefinitions={COLUMNS}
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

/**
 * Edit subnet associations: subnets that join get AssociateRouteTable (or a replaced
 * association), subnets that leave fall back to the main route table.
 */
export function EditSubnetAssociationsPage() {
  const { routeTableId = '' } = useParams();
  const { data, error, isPending, refetch } = useRouteTable(routeTableId);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Route table not found"
        message={`The route table ${routeTableId} does not exist in this Region.`}
        backHref={vpcPaths.routeTables}
        backText="Back to Route tables"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="route table"
        onRetry={() => void refetch()}
      />
    );
  }
  if (isPending) return <LoadingState text="Loading route table" />;
  return <AssociationsForm routeTable={data} />;
}
