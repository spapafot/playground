import {
  CreateFlowLogsCommand,
  type CreateFlowLogsCommandInput,
  DeleteFlowLogsCommand,
  type DestinationFileFormat,
  type EC2Client,
  type FlowLog,
  type FlowLogsResourceType,
  paginateDescribeFlowLogs,
  type TrafficType,
} from '@aws-sdk/client-ec2';
import type { IAMClient } from '@aws-sdk/client-iam';
import { type Ec2Tag, nameFromTags, toIsoTime, toTags } from '../../ec2/ec2-mappers.js';
import { assertAllDeleted, VpcRequestError } from '../vpc-errors.js';
import { collect } from '../vpc-pages.js';
import { nameTagSpecifications } from '../vpc-tags.js';
import { type FlowLogRole, resolveFlowLogRole } from './flow-log-role.js';

export const TRAFFIC_TYPES = ['ACCEPT', 'REJECT', 'ALL'] as const satisfies TrafficType[];
/** Seconds; EC2 takes no others. */
export const AGGREGATION_INTERVALS = [60, 600] as const;

/** Of the log files in S3; EC2 takes no others. */
export const FILE_FORMATS = ['plain-text', 'parquet'] as const satisfies DestinationFileFormat[];

const HTTP_BAD_REQUEST = 400;
const RESOURCE_TYPES: ReadonlyArray<readonly [idPrefix: string, type: FlowLogsResourceType]> = [
  ['vpc-', 'VPC'],
  ['subnet-', 'Subnet'],
  ['eni-', 'NetworkInterface'],
  ['tgw-', 'TransitGateway'],
];

export interface FlowLogSummary {
  flowLogId: string;
  name: string | null;
  resourceId: string | null;
  /** ACCEPT, REJECT or ALL. */
  trafficType: string | null;
  /** cloud-watch-logs, s3 or kinesis-data-firehose. */
  destinationType: string | null;
  /** The log group's name, or the ARN of the bucket or stream. */
  destination: string | null;
  roleArn: string | null;
  /** Seconds. */
  maxAggregationInterval: number | null;
  logFormat: string | null;
  /** plain-text or parquet, for flow logs in S3. */
  fileFormat: string | null;
  status: string | null;
  /** SUCCESS or FAILED, null before the first delivery. */
  deliveryStatus: string | null;
  deliveryError: string | null;
  createdAt: string | null;
  tags: Ec2Tag[];
}

export type FlowLogDestination =
  | { type: 'cloud-watch-logs'; logGroupName: string; role: FlowLogRole }
  | {
      type: 's3';
      /** The bucket's ARN, with a folder when there is one. */
      bucketArn: string;
      fileFormat: (typeof FILE_FORMATS)[number];
      hiveCompatiblePartitions: boolean;
      perHourPartition: boolean;
    };

export interface CreateFlowLogInput {
  name?: string;
  /** All of one kind, such as subnets. */
  resourceIds: string[];
  /** Left out for transit gateways: EC2 refuses one there. */
  trafficType?: (typeof TRAFFIC_TYPES)[number];
  maxAggregationInterval: (typeof AGGREGATION_INTERVALS)[number];
  destination: FlowLogDestination;
  /** The default format when left out. */
  logFormat?: string;
  tags: Ec2Tag[];
}

export function toFlowLogSummary(flowLog: FlowLog): FlowLogSummary {
  return {
    flowLogId: flowLog.FlowLogId ?? '',
    name: nameFromTags(flowLog.Tags),
    resourceId: flowLog.ResourceId ?? null,
    trafficType: flowLog.TrafficType ?? null,
    destinationType: flowLog.LogDestinationType ?? null,
    destination: flowLog.LogGroupName ?? flowLog.LogDestination ?? null,
    roleArn: flowLog.DeliverLogsPermissionArn ?? null,
    maxAggregationInterval: flowLog.MaxAggregationInterval ?? null,
    logFormat: flowLog.LogFormat ?? null,
    fileFormat: flowLog.DestinationOptions?.FileFormat ?? null,
    status: flowLog.FlowLogStatus ?? null,
    deliveryStatus: flowLog.DeliverLogsStatus ?? null,
    deliveryError: flowLog.DeliverLogsErrorMessage ?? null,
    createdAt: toIsoTime(flowLog.CreationTime),
    tags: toTags(flowLog.Tags),
  };
}

export function resourceTypeOf(resourceId: string): FlowLogsResourceType | undefined {
  return RESOURCE_TYPES.find(([prefix]) => resourceId.startsWith(prefix))?.[1];
}

export function isTransitGateway(resourceId: string): boolean {
  return resourceTypeOf(resourceId) === 'TransitGateway';
}

export async function listFlowLogs(
  client: EC2Client,
  resourceId?: string,
): Promise<FlowLogSummary[]> {
  const Filter = resourceId ? [{ Name: 'resource-id', Values: [resourceId] }] : undefined;
  const flowLogs = await collect(
    paginateDescribeFlowLogs({ client }, { Filter }),
    (page) => page.FlowLogs,
  );
  return flowLogs.map(toFlowLogSummary);
}

function toDestinationInput(
  destination: FlowLogDestination,
  roleArn: string | undefined,
): Partial<CreateFlowLogsCommandInput> {
  if (destination.type === 'cloud-watch-logs') {
    return {
      LogDestinationType: 'cloud-watch-logs',
      LogGroupName: destination.logGroupName,
      DeliverLogsPermissionArn: roleArn,
    };
  }
  return {
    LogDestinationType: 's3',
    LogDestination: destination.bucketArn,
    DestinationOptions: {
      FileFormat: destination.fileFormat,
      HiveCompatiblePartitions: destination.hiveCompatiblePartitions,
      PerHourPartition: destination.perHourPartition,
    },
  };
}

/** CreateFlowLogs answers 200 for resources it refused, with the others created. */
async function sendCreate(
  client: EC2Client,
  input: CreateFlowLogInput,
  roleArn: string | undefined,
): Promise<string[]> {
  const { FlowLogIds: flowLogIds = [], Unsuccessful: failures = [] } = await client.send(
    new CreateFlowLogsCommand({
      ResourceIds: input.resourceIds,
      ResourceType: resourceTypeOf(input.resourceIds[0] ?? ''),
      TrafficType: input.trafficType,
      MaxAggregationInterval: input.maxAggregationInterval,
      LogFormat: input.logFormat,
      TagSpecifications: nameTagSpecifications('vpc-flow-log', input.name, input.tags),
      ...toDestinationInput(input.destination, roleArn),
    }),
  );
  const failure = failures[0];
  if (!failure) return flowLogIds;
  if (flowLogIds.length > 0) {
    await client.send(new DeleteFlowLogsCommand({ FlowLogIds: flowLogIds }));
  }
  // The item's code is an HTTP status such as "400"
  throw new VpcRequestError(
    'InvalidParameter',
    failure.Error?.Message ?? `Could not create a flow log for ${failure.ResourceId ?? ''}.`,
    HTTP_BAD_REQUEST,
  );
}

/** Creates one flow log per resource, or none: a failure removes a role made for it too. */
export async function createFlowLogs(
  client: EC2Client,
  iam: IAMClient,
  input: CreateFlowLogInput,
): Promise<string[]> {
  if (input.destination.type === 's3') return sendCreate(client, input, undefined);
  const role = await resolveFlowLogRole(iam, input.destination.role);
  try {
    return await sendCreate(client, input, role.roleArn);
  } catch (error) {
    await role.undo();
    throw error;
  }
}

export async function deleteFlowLog(client: EC2Client, flowLogId: string): Promise<void> {
  const output = await client.send(new DeleteFlowLogsCommand({ FlowLogIds: [flowLogId] }));
  assertAllDeleted(output.Unsuccessful, 'flow log');
}
