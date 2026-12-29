import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { formatListDate, formatValue, MISSING_VALUE } from '../../ec2/ec2-format';
import { iamPaths } from '../../iam/iam-paths';
import { s3Paths } from '../../s3/s3-paths';
import {
  manageTagsAction,
  type ResourceAction,
  ResourceActions,
} from '../components/ResourceActions';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { vpcPaths } from '../vpc-paths';
import {
  bucketNameOf,
  formatDestinationType,
  formatFileFormat,
  formatInterval,
  formatTrafficType,
  roleNameOf,
} from './flow-log-format';
import { resourceKindOf } from './flow-log-resources';
import type { FlowLogSummary } from './flow-logs-api';
import { useDeleteFlowLog, useFlowLogs } from './flow-logs-queries';

function DestinationLink({ flowLog }: { flowLog: FlowLogSummary }) {
  const { destination, destinationType } = flowLog;
  if (!destination) return <>{MISSING_VALUE}</>;
  if (destinationType === 'cloud-watch-logs') {
    return <RouterLink href={cloudwatchPaths.logGroup(destination)}>{destination}</RouterLink>;
  }
  if (destinationType === 's3') {
    return <RouterLink href={s3Paths.bucket(bucketNameOf(destination))}>{destination}</RouterLink>;
  }
  return <>{destination}</>;
}

const TRAFFIC_TYPE_COLUMN_ID = 'trafficType';

const COLUMNS: TableProps.ColumnDefinition<FlowLogSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    minWidth: 150,
    cell: (flowLog) => formatValue(flowLog.name),
    sortingField: 'name',
  },
  {
    id: 'flowLogId',
    header: 'Flow log ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: (flowLog) => flowLog.flowLogId,
    sortingField: 'flowLogId',
    isRowHeader: true,
  },
  {
    id: TRAFFIC_TYPE_COLUMN_ID,
    header: 'Filter',
    minWidth: 100,
    cell: (flowLog) => formatTrafficType(flowLog.trafficType),
    sortingField: 'trafficType',
  },
  {
    id: 'destinationType',
    header: 'Destination type',
    minWidth: 170,
    cell: (flowLog) => formatDestinationType(flowLog.destinationType),
    sortingField: 'destinationType',
  },
  {
    id: 'destination',
    header: 'Destination name',
    minWidth: 240,
    cell: (flowLog) => <DestinationLink flowLog={flowLog} />,
    sortingField: 'destination',
  },
  {
    id: 'fileFormat',
    header: 'Log file format',
    minWidth: 150,
    cell: (flowLog) => formatFileFormat(flowLog.fileFormat),
    sortingField: 'fileFormat',
  },
  {
    id: 'role',
    header: 'IAM role',
    minWidth: 180,
    cell: ({ roleArn }) => {
      if (!roleArn) return MISSING_VALUE;
      const roleName = roleNameOf(roleArn);
      return <RouterLink href={iamPaths.role(roleName)}>{roleName}</RouterLink>;
    },
  },
  {
    id: 'maxAggregationInterval',
    header: 'Maximum aggregation interval',
    minWidth: 260,
    cell: (flowLog) => formatInterval(flowLog.maxAggregationInterval),
    sortingField: 'maxAggregationInterval',
  },
  {
    id: 'status',
    header: 'Status',
    minWidth: COLUMN_WIDTHS.state,
    cell: (flowLog) => <VpcStateIndicator state={flowLog.status} />,
    sortingField: 'status',
  },
  {
    id: 'createdAt',
    header: 'Creation time',
    minWidth: COLUMN_WIDTHS.date,
    cell: (flowLog) => formatListDate(flowLog.createdAt),
    sortingField: 'createdAt',
  },
];

/** The flow logs of a transit gateway have no traffic type. */
const TRANSIT_GATEWAY_COLUMNS = COLUMNS.filter(({ id }) => id !== TRAFFIC_TYPE_COLUMN_ID);

interface DeleteFlowLogModalProps {
  flowLog: FlowLogSummary;
  onDismiss: () => void;
}

function DeleteFlowLogModal({ flowLog, onDismiss }: DeleteFlowLogModalProps) {
  const deletion = useDeleteFlowLog();
  return (
    <DeleteResourceModal
      resourceType="flow log"
      name={flowLog.flowLogId}
      deletion={deletion}
      variables={flowLog.flowLogId}
      onDismiss={onDismiss}
    >
      The records it has already written are kept.
    </DeleteResourceModal>
  );
}

const ACTIONS: ReadonlyArray<ResourceAction<FlowLogSummary>> = [
  manageTagsAction((flowLog) => flowLog.flowLogId, ['flow-logs']),
  {
    id: 'delete',
    text: 'Delete flow log',
    renderDialog: (flowLog, close) => <DeleteFlowLogModal flowLog={flowLog} onDismiss={close} />,
  },
];

function searchTexts(flowLog: FlowLogSummary): string[] {
  return [
    flowLog.flowLogId,
    flowLog.name,
    formatTrafficType(flowLog.trafficType),
    formatDestinationType(flowLog.destinationType),
    flowLog.destination,
    ...flowLog.tags.map((tag) => `${tag.key}: ${tag.value}`),
  ].filter((text) => text !== null);
}

/** The "Flow logs" tab of a VPC, a subnet, a network interface or a transit gateway: its own only. */
export function FlowLogsTab({ resourceId }: { resourceId: string }) {
  const navigate = useNavigate();
  const flowLogs = useFlowLogs(resourceId);
  const { isTransitGateway } = resourceKindOf([resourceId]);
  const openCreate = () => navigate(vpcPaths.createFlowLog([resourceId]));
  return (
    <ResourceTable
      title="Flow logs"
      variant="container"
      query={flowLogs}
      columnDefinitions={isTransitGateway ? TRANSIT_GATEWAY_COLUMNS : COLUMNS}
      getKey={(flowLog) => flowLog.flowLogId}
      getName={(flowLog) => flowLog.flowLogId}
      getSearchTexts={searchTexts}
      emptyTitle="No flow logs"
      emptyDescription="No flow log records the traffic of this resource."
      emptyAction={<Button onClick={openCreate}>Create flow log</Button>}
      isSelectable
      renderActions={(selected) => (
        <SpaceBetween direction="horizontal" size="xs">
          <ResourceActions resource={selected} actions={ACTIONS} ariaLabel="Flow log actions" />
          <Button onClick={openCreate}>Create flow log</Button>
        </SpaceBetween>
      )}
    />
  );
}
