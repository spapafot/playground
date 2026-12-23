import type { TableProps } from '@cloudscape-design/components/table';

import { RouterLink } from '../../../components/RouterLink';
import { formatValue } from '../../ec2/ec2-format';
import { VpcResourceList } from '../components/VpcResourceList';
import { dhcpOptionSetPaths } from '../vpc-paths';
import { dhcpOptionSetActions } from './dhcp-option-set-actions';
import type { DhcpOptionSetSummary } from './dhcp-option-sets-api';
import { useDhcpOptionSets } from './dhcp-option-sets-queries';

const COLUMNS: TableProps.ColumnDefinition<DhcpOptionSetSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (optionSet) => formatValue(optionSet.name),
    sortingField: 'name',
  },
  {
    id: 'id',
    header: 'DHCP option set ID',
    cell: ({ dhcpOptionsId }) => (
      <RouterLink href={dhcpOptionSetPaths.details(dhcpOptionsId)}>{dhcpOptionsId}</RouterLink>
    ),
    sortingField: 'dhcpOptionsId',
    isRowHeader: true,
  },
  {
    id: 'domainName',
    header: 'Domain name',
    cell: (optionSet) => formatValue(optionSet.domainName),
    sortingField: 'domainName',
  },
  {
    id: 'domainNameServers',
    header: 'Domain name servers',
    cell: (optionSet) => formatValue(optionSet.domainNameServers.join(', ')),
  },
  {
    id: 'ntpServers',
    header: 'NTP servers',
    cell: (optionSet) => formatValue(optionSet.ntpServers.join(', ')),
  },
  {
    id: 'netbiosNameServers',
    header: 'NetBIOS name servers',
    cell: (optionSet) => formatValue(optionSet.netbiosNameServers.join(', ')),
  },
  {
    id: 'ownerId',
    header: 'Owner ID',
    cell: (optionSet) => formatValue(optionSet.ownerId),
  },
];
const ACTIONS = dhcpOptionSetActions();

export function DhcpOptionSetListPage() {
  return (
    <VpcResourceList
      title="DHCP option sets"
      resourceType="DHCP option set"
      paths={dhcpOptionSetPaths}
      query={useDhcpOptionSets()}
      columnDefinitions={COLUMNS}
      getId={(optionSet) => optionSet.dhcpOptionsId}
      getTexts={(optionSet) => [
        optionSet.name,
        optionSet.domainName,
        ...optionSet.domainNameServers,
        ...optionSet.ntpServers,
        ...optionSet.netbiosNameServers,
      ]}
      actions={ACTIONS}
    />
  );
}
