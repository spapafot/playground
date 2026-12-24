import type { TableProps } from '@cloudscape-design/components/table';

import { formatValue } from '../../ec2/ec2-format';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { editableNameColumn, useInlineNameEdit } from '../components/inline-name';
import { ResourceLink } from '../components/network-links';
import { VpcResourceList } from '../components/VpcResourceList';
import { trafficMirrorFilterPaths } from '../vpc-paths';
import { useTrafficMirrorFilterActions } from './filter-actions';
import { formatNetworkServices } from './filter-format';
import type { TrafficMirrorFilterSummary } from './filters-api';
import { useTrafficMirrorFilters } from './filters-queries';

const COLUMNS: TableProps.ColumnDefinition<TrafficMirrorFilterSummary>[] = [
  editableNameColumn(),
  {
    id: 'id',
    header: 'Traffic mirror filter ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ trafficMirrorFilterId }) => (
      <ResourceLink paths={trafficMirrorFilterPaths} id={trafficMirrorFilterId} />
    ),
    sortingField: 'trafficMirrorFilterId',
    isRowHeader: true,
  },
  {
    id: 'description',
    header: 'Description',
    minWidth: COLUMN_WIDTHS.address,
    cell: ({ description }) => formatValue(description),
    sortingField: 'description',
  },
  {
    id: 'inboundRules',
    header: 'Inbound rules',
    minWidth: COLUMN_WIDTHS.state,
    cell: ({ inboundRules }) => inboundRules.length,
    sortingComparator: (first, second) => first.inboundRules.length - second.inboundRules.length,
  },
  {
    id: 'outboundRules',
    header: 'Outbound rules',
    minWidth: COLUMN_WIDTHS.state,
    cell: ({ outboundRules }) => outboundRules.length,
    sortingComparator: (first, second) => first.outboundRules.length - second.outboundRules.length,
  },
  {
    id: 'networkServices',
    header: 'Network services',
    minWidth: COLUMN_WIDTHS.address,
    cell: ({ mirrorsAmazonDns }) => formatNetworkServices(mirrorsAmazonDns),
    sortingField: 'mirrorsAmazonDns',
  },
];

const getId = (filter: TrafficMirrorFilterSummary) => filter.trafficMirrorFilterId;

export function TrafficMirrorFilterListPage() {
  return (
    <VpcResourceList
      title="Traffic mirror filters"
      resourceType="traffic mirror filter"
      paths={trafficMirrorFilterPaths}
      query={useTrafficMirrorFilters()}
      columnDefinitions={COLUMNS}
      inlineEdit={useInlineNameEdit<TrafficMirrorFilterSummary>('traffic-mirror-filters', getId)}
      getId={getId}
      getTexts={({ name, description, mirrorsAmazonDns }) => [
        name,
        description,
        formatNetworkServices(mirrorsAmazonDns),
      ]}
      actions={useTrafficMirrorFilterActions()}
    />
  );
}
