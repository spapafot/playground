import type { TableProps } from '@cloudscape-design/components/table';

import { formatValue } from '../../ec2/ec2-format';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { editableNameColumn, useInlineNameEdit } from '../components/inline-name';
import { ResourceLink } from '../components/network-links';
import { VpcResourceList } from '../components/VpcResourceList';
import { trafficMirrorTargetPaths } from '../vpc-paths';
import { useTrafficMirrorTargetActions } from './target-actions';
import { formatTargetType } from './target-types';
import { TargetResourceLink } from './TargetResourceLink';
import type { TrafficMirrorTargetSummary } from './targets-api';
import { useTrafficMirrorTargets } from './targets-queries';

const COLUMNS: TableProps.ColumnDefinition<TrafficMirrorTargetSummary>[] = [
  editableNameColumn(),
  {
    id: 'id',
    header: 'Traffic mirror target ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ trafficMirrorTargetId }) => (
      <ResourceLink paths={trafficMirrorTargetPaths} id={trafficMirrorTargetId} />
    ),
    sortingField: 'trafficMirrorTargetId',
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
    id: 'targetType',
    header: 'Target type',
    minWidth: COLUMN_WIDTHS.address,
    cell: ({ targetType }) => formatTargetType(targetType),
    sortingField: 'targetType',
  },
  {
    id: 'target',
    header: 'Target',
    minWidth: COLUMN_WIDTHS.id,
    cell: (target) => <TargetResourceLink {...target} />,
    sortingField: 'resourceId',
  },
  {
    id: 'ownerId',
    header: 'Owner ID',
    minWidth: COLUMN_WIDTHS.accountId,
    cell: ({ ownerId }) => formatValue(ownerId),
    sortingField: 'ownerId',
  },
];

const getId = (target: TrafficMirrorTargetSummary) => target.trafficMirrorTargetId;

export function TrafficMirrorTargetListPage() {
  return (
    <VpcResourceList
      title="Traffic mirror targets"
      resourceType="traffic mirror target"
      paths={trafficMirrorTargetPaths}
      query={useTrafficMirrorTargets()}
      columnDefinitions={COLUMNS}
      inlineEdit={useInlineNameEdit<TrafficMirrorTargetSummary>('traffic-mirror-targets', getId)}
      getId={getId}
      getTexts={({ name, description, targetType, resourceId }) => [
        name,
        description,
        formatTargetType(targetType),
        resourceId,
      ]}
      actions={useTrafficMirrorTargetActions()}
    />
  );
}
