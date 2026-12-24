import type { TableProps } from '@cloudscape-design/components/table';

import { formatValue } from '../../ec2/ec2-format';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { editableNameColumn, useInlineNameEdit } from '../components/inline-name';
import { ResourceLink } from '../components/network-links';
import { VpcResourceList } from '../components/VpcResourceList';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { formatEndpointType } from '../endpoints/endpoint-format';
import { formatYesNo } from '../vpc-format';
import { endpointServicePaths } from '../vpc-paths';
import { useEndpointServiceActions } from './endpoint-service-actions';
import type { EndpointServiceSummary } from './endpoint-services-api';
import { useOwnEndpointServices } from './endpoint-services-queries';

const COLUMNS: TableProps.ColumnDefinition<EndpointServiceSummary>[] = [
  editableNameColumn(),
  {
    id: 'id',
    header: 'Service ID',
    minWidth: COLUMN_WIDTHS.endpointServiceId,
    cell: (service) => <ResourceLink paths={endpointServicePaths} id={service.serviceId} />,
    sortingField: 'serviceId',
    isRowHeader: true,
  },
  {
    id: 'serviceName',
    header: 'Service name',
    minWidth: 320,
    cell: (service) => formatValue(service.serviceName),
    sortingField: 'serviceName',
  },
  {
    id: 'serviceType',
    header: 'Type',
    minWidth: COLUMN_WIDTHS.state,
    cell: (service) => formatEndpointType(service.serviceType),
    sortingField: 'serviceType',
  },
  {
    id: 'state',
    header: 'State',
    minWidth: COLUMN_WIDTHS.state,
    cell: (service) => <VpcStateIndicator state={service.state} />,
    sortingField: 'state',
  },
  {
    id: 'acceptanceRequired',
    header: 'Acceptance required',
    minWidth: COLUMN_WIDTHS.state,
    cell: (service) => formatYesNo(service.acceptanceRequired),
    sortingField: 'acceptanceRequired',
  },
  {
    id: 'privateDnsName',
    header: 'Private DNS name',
    minWidth: COLUMN_WIDTHS.id,
    cell: (service) => formatValue(service.privateDnsName),
    sortingField: 'privateDnsName',
  },
];

export function EndpointServiceListPage() {
  return (
    <VpcResourceList
      title="Endpoint services"
      resourceType="endpoint service"
      paths={endpointServicePaths}
      query={useOwnEndpointServices()}
      columnDefinitions={COLUMNS}
      inlineEdit={useInlineNameEdit<EndpointServiceSummary>(
        'endpoint-services',
        (service) => service.serviceId,
      )}
      getId={(service) => service.serviceId}
      getTexts={({ name, serviceName, state, privateDnsName }) => [
        name,
        serviceName,
        state,
        privateDnsName,
      ]}
      actions={useEndpointServiceActions()}
    />
  );
}
