import type { TableProps } from '@cloudscape-design/components/table';

import { CertificateArn } from '../../../components/CertificateArn';
import { RouterLink } from '../../../components/RouterLink';
import { formatValue } from '../../ec2/ec2-format';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { editableNameColumn, useInlineNameEdit } from '../components/inline-name';
import { VpcResourceList } from '../components/VpcResourceList';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { customerGatewayPaths } from '../vpc-paths';
import { customerGatewayActions } from './customer-gateway-actions';
import type { CustomerGatewaySummary } from './customer-gateways-api';
import { useCustomerGateways } from './customer-gateways-queries';

const COLUMNS: TableProps.ColumnDefinition<CustomerGatewaySummary>[] = [
  editableNameColumn(),
  {
    id: 'id',
    header: 'Customer gateway ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ customerGatewayId }) => (
      <RouterLink href={customerGatewayPaths.details(customerGatewayId)}>
        {customerGatewayId}
      </RouterLink>
    ),
    sortingField: 'customerGatewayId',
    isRowHeader: true,
  },
  {
    id: 'state',
    header: 'State',
    minWidth: COLUMN_WIDTHS.state,
    cell: (gateway) => <VpcStateIndicator state={gateway.state} />,
    sortingField: 'state',
  },
  {
    id: 'bgpAsn',
    header: 'BGP ASN',
    cell: (gateway) => formatValue(gateway.bgpAsn),
    sortingComparator: (left, right) => Number(left.bgpAsn) - Number(right.bgpAsn),
  },
  {
    id: 'ipAddress',
    header: 'IP address',
    minWidth: COLUMN_WIDTHS.address,
    cell: (gateway) => formatValue(gateway.ipAddress),
    sortingField: 'ipAddress',
  },
  { id: 'type', header: 'Type', cell: (gateway) => formatValue(gateway.type) },
  { id: 'device', header: 'Device', cell: (gateway) => formatValue(gateway.deviceName) },
  {
    id: 'certificateArn',
    header: 'Certificate ARN',
    cell: (gateway) => <CertificateArn arn={gateway.certificateArn} />,
  },
];
const ACTIONS = customerGatewayActions();

export function CustomerGatewayListPage() {
  return (
    <VpcResourceList
      title="Customer gateways"
      resourceType="customer gateway"
      paths={customerGatewayPaths}
      query={useCustomerGateways()}
      columnDefinitions={COLUMNS}
      inlineEdit={useInlineNameEdit<CustomerGatewaySummary>(
        'customer-gateways',
        (gateway) => gateway.customerGatewayId,
      )}
      getId={(gateway) => gateway.customerGatewayId}
      getTexts={({ name, state, bgpAsn, ipAddress, deviceName, certificateArn }) => [
        name,
        state,
        bgpAsn,
        ipAddress,
        deviceName,
        certificateArn,
      ]}
      actions={ACTIONS}
    />
  );
}
