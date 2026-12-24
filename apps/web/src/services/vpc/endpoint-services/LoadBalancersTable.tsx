import Box from '@cloudscape-design/components/box';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { formatValue } from '../../ec2/ec2-format';
import { ResourceLink } from '../components/network-links';
import { endpointServicePaths } from '../vpc-paths';
import { LOAD_BALANCERS_ERROR, selectedLoadBalancers } from './endpoint-service-form';
import type { LoadBalancerType, ServiceLoadBalancer } from './endpoint-services-api';
import { useServiceLoadBalancers } from './endpoint-services-queries';
import { LOAD_BALANCER_COLUMNS } from './load-balancer-columns';

const TYPE_LABELS: Readonly<Record<LoadBalancerType, string>> = {
  network: 'Network Load Balancers',
  gateway: 'Gateway Load Balancers',
};

interface LoadBalancersTableProps {
  type: LoadBalancerType;
  /** The service whose load balancers can be chosen again; left out for a new one. */
  serviceId?: string;
  selectedArns: readonly string[];
  showErrors: boolean;
  onChange: (arns: string[]) => void;
}

/** "Available load balancers": what the service stands on. */
export function LoadBalancersTable({
  type,
  serviceId,
  selectedArns,
  showErrors,
  onChange,
}: LoadBalancersTableProps) {
  const loadBalancers = useServiceLoadBalancers();
  const items = (loadBalancers.data ?? []).filter((loadBalancer) => loadBalancer.type === type);
  const selected = selectedLoadBalancers(items, selectedArns);
  const zones = [...new Set(selected.flatMap((item) => item.availabilityZones))].sort();
  if (loadBalancers.error) {
    return (
      <ResourceErrorAlert
        error={loadBalancers.error}
        resourceLabel="load balancers"
        onRetry={() => void loadBalancers.refetch()}
      />
    );
  }
  return (
    <Table
      items={items}
      columnDefinitions={[
        ...LOAD_BALANCER_COLUMNS,
        {
          id: 'endpointServiceId',
          header: 'Endpoint service',
          cell: ({ endpointServiceId }: ServiceLoadBalancer) => (
            <ResourceLink paths={endpointServicePaths} id={endpointServiceId} />
          ),
        },
      ]}
      trackBy="loadBalancerArn"
      loading={loadBalancers.isPending}
      loadingText="Loading load balancers"
      selectionType="multi"
      selectedItems={selected}
      // A load balancer can be behind one endpoint service only
      isItemDisabled={({ endpointServiceId }) =>
        endpointServiceId !== null && endpointServiceId !== serviceId
      }
      onSelectionChange={({ detail }) =>
        onChange(detail.selectedItems.map((item) => item.loadBalancerArn))
      }
      ariaLabels={{
        selectionGroupLabel: 'Load balancer selection',
        allItemsSelectionLabel: () => 'Select all load balancers',
        itemSelectionLabel: (_selection, { name }) => `Select ${name}`,
      }}
      header={
        <Header
          variant="h2"
          counter={`(${selected.length}/${items.length})`}
          description="The load balancers that receive the requests of the endpoints. Each one can be behind one endpoint service."
        >
          Available load balancers
        </Header>
      }
      empty={
        <EmptyState
          title={`No ${TYPE_LABELS[type]}`}
          description="Create one on the Load Balancers page of EC2 first."
        />
      }
      footer={
        <SpaceBetween size="xs">
          <Box>Included Availability Zones: {formatValue(zones.join(', '))}</Box>
          {showErrors && selected.length === 0 && (
            <StatusIndicator type="error">{LOAD_BALANCERS_ERROR}</StatusIndicator>
          )}
        </SpaceBetween>
      }
    />
  );
}
