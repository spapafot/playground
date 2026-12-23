import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatListDate, formatValue } from '../../ec2/ec2-format';
import { editableNameColumn, useInlineNameEdit } from '../components/inline-name';
import { VpcLink } from '../components/network-links';
import { ResourceActions } from '../components/ResourceActions';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { endpointPaths } from '../vpc-paths';
import { useEndpointActions } from './endpoint-actions';
import { formatEndpointType } from './endpoint-format';
import type { EndpointSummary } from './endpoints-api';
import { useEndpoints } from './endpoints-queries';

const COLUMNS: TableProps.ColumnDefinition<EndpointSummary>[] = [
  editableNameColumn(),
  {
    id: 'endpointId',
    header: 'VPC endpoint ID',
    cell: (endpoint) => (
      <RouterLink href={endpointPaths.details(endpoint.endpointId)}>
        {endpoint.endpointId}
      </RouterLink>
    ),
    sortingField: 'endpointId',
    isRowHeader: true,
  },
  {
    id: 'endpointType',
    header: 'Endpoint type',
    cell: (endpoint) => formatEndpointType(endpoint.endpointType),
    sortingField: 'endpointType',
  },
  {
    id: 'state',
    header: 'Status',
    cell: (endpoint) => <VpcStateIndicator state={endpoint.state} />,
    sortingField: 'state',
  },
  {
    id: 'serviceName',
    header: 'Service name',
    cell: (endpoint) => formatValue(endpoint.serviceName),
    sortingField: 'serviceName',
  },
  {
    id: 'vpcId',
    header: 'VPC ID',
    cell: (endpoint) => <VpcLink vpcId={endpoint.vpcId} />,
    sortingField: 'vpcId',
  },
  {
    id: 'subnets',
    header: 'Subnets',
    cell: (endpoint) => formatValue(endpoint.subnetIds.join(', ')),
  },
  {
    id: 'createdAt',
    header: 'Creation time',
    cell: (endpoint) => formatListDate(endpoint.createdAt),
    sortingField: 'createdAt',
  },
];

function searchTexts(endpoint: EndpointSummary): string[] {
  return [
    endpoint.endpointId,
    endpoint.name,
    formatEndpointType(endpoint.endpointType),
    endpoint.state,
    endpoint.serviceName,
    endpoint.vpcId,
    ...endpoint.subnetIds,
    ...endpoint.tags.map((tag) => `${tag.key}: ${tag.value}`),
  ].filter((text) => text !== null);
}

export function EndpointListPage() {
  const navigate = useNavigate();
  const endpoints = useEndpoints();
  const inlineEdit = useInlineNameEdit<EndpointSummary>(
    'endpoints',
    (endpoint) => endpoint.endpointId,
  );
  const actions = useEndpointActions();
  const openCreate = () => navigate(endpointPaths.create());
  return (
    <ResourceTable
      title="Endpoints"
      info={<InfoLink topic="Endpoints" />}
      query={endpoints}
      columnDefinitions={COLUMNS}
      inlineEdit={inlineEdit}
      getKey={(endpoint) => endpoint.endpointId}
      getName={(endpoint) => endpoint.endpointId}
      getSearchTexts={searchTexts}
      emptyTitle="No endpoints"
      emptyDescription="You don't have any endpoints in this Region."
      emptyAction={<Button onClick={openCreate}>Create endpoint</Button>}
      isSelectable
      renderActions={(selected) => (
        <SpaceBetween direction="horizontal" size="xs">
          <ResourceActions resource={selected} actions={actions} />
          <Button variant="primary" onClick={openCreate}>
            Create endpoint
          </Button>
        </SpaceBetween>
      )}
    />
  );
}
