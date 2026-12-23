import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { lookupStatusProps } from '../../ec2/components/network-select-status';
import { isMissingResource } from '../components/missing-resource';
import { RouteTarget } from '../route-tables/route-display';
import { useRouteTables } from '../route-tables/route-tables-queries';
import { formatIdWithName } from '../vpc-format';
import { vpcPaths } from '../vpc-paths';
import { useSetSubnetRouteTable, useVpcSubnet } from './subnets-queries';
import type { SubnetSummary } from './subnet-types';

const SELECT_ID = 'subnet-route-table';

function RouteTableForm({ subnet }: { subnet: SubnetSummary }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const routeTables = useRouteTables(subnet.vpcId ?? undefined);
  const save = useSetSubnetRouteTable(subnet.subnetId);
  const [openedId] = useState(subnet.routeTableId);
  const [routeTableId, setRouteTableId] = useState(openedId);
  const detailsPath = vpcPaths.subnet(subnet.subnetId);
  const options: SelectProps.Option[] = (routeTables.data ?? []).map((table) => ({
    value: table.routeTableId,
    label: formatIdWithName(table.routeTableId, table.name),
    description: table.main ? 'Main route table' : undefined,
  }));
  const chosenTable = routeTables.data?.find((table) => table.routeTableId === routeTableId);

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (!routeTableId) return;
    if (routeTableId === openedId) {
      navigate(detailsPath);
      return;
    }
    save.mutate(routeTableId, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `You have successfully changed the route table association of ${subnet.subnetId} to ${routeTableId}.`,
        });
        navigate(detailsPath);
      },
      onError: (error) => reportError(error, 'Failed to change the route table association'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Edit route table association</Header>}
        actions={
          <FormActions
            submitLabel="Save"
            isSubmitting={save.isPending}
            isSubmitDisabled={!routeTableId}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <Container header={<Header variant="h2">Subnet route table settings</Header>}>
          <SpaceBetween size="l">
            <KeyValuePairs items={[{ label: 'Subnet ID', value: subnet.subnetId }]} />
            <FormField label="Route table ID" controlId={SELECT_ID}>
              <Select
                controlId={SELECT_ID}
                placeholder="Select a route table"
                filteringType="auto"
                empty="No route tables"
                options={options}
                selectedOption={options.find((option) => option.value === routeTableId) ?? null}
                onChange={({ detail }) => setRouteTableId(detail.selectedOption.value ?? null)}
                {...lookupStatusProps(routeTables, 'Loading route tables')}
              />
            </FormField>
            {chosenTable && (
              <Table
                variant="embedded"
                items={chosenTable.routes}
                trackBy="destination"
                header={<Header variant="h3">{`Routes (${chosenTable.routes.length})`}</Header>}
                columnDefinitions={[
                  {
                    id: 'destination',
                    header: 'Destination',
                    cell: (route) => route.destination,
                    isRowHeader: true,
                  },
                  {
                    id: 'target',
                    header: 'Target',
                    cell: (route) => <RouteTarget route={route} />,
                  },
                ]}
                empty={
                  <EmptyState title="No routes" description="This route table has no routes." />
                }
              />
            )}
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}

export function EditSubnetRouteTablePage() {
  const { subnetId = '' } = useParams();
  const { data, error, isPending, refetch } = useVpcSubnet(subnetId);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Subnet not found"
        message={`The subnet ${subnetId} does not exist in this Region.`}
        backHref={vpcPaths.subnets}
        backText="Back to Subnets"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="subnet" onRetry={() => void refetch()} />
    );
  }
  if (isPending) return <LoadingState text="Loading subnet" />;
  return <RouteTableForm subnet={data} />;
}
