import { type ServiceRoleChoice, serviceRoleError } from '../../../components/service-role';
import { DEFAULT_LOG_FIELDS, toLogFormat, TRANSIT_GATEWAY_LOG_FIELDS } from './flow-log-fields';
import { resourceKindOf } from './flow-log-resources';
import type {
  CreateFlowLogInput,
  FlowLogDestination,
  FlowLogFileFormat,
  FlowLogInterval,
  FlowLogTrafficType,
} from './flow-logs-api';

export type FlowLogDestinationType = FlowLogDestination['type'];

export interface FlowLogDraft {
  /** This and the interval are not used for a transit gateway. */
  trafficType: FlowLogTrafficType;
  maxAggregationInterval: FlowLogInterval;
  destinationType: FlowLogDestinationType;
  logGroupName: string;
  role: ServiceRoleChoice;
  bucketArn: string;
  fileFormat: FlowLogFileFormat;
  hiveCompatiblePartitions: boolean;
  perHourPartition: boolean;
  isCustomFormat: boolean;
  /** The fields of the custom format, in the order they were chosen. */
  fields: readonly string[];
}

export interface FlowLogErrors {
  logGroupName?: string;
  role?: string;
  bucketArn?: string;
  fields?: string;
}

/** EC2 takes no other for a transit gateway. */
const TRANSIT_GATEWAY_INTERVAL: FlowLogInterval = 60;
const LOG_GROUP_NAME_PATTERN = /^[\w./#-]{1,512}$/;
const BUCKET_ARN_PATTERN = /^arn:aws:s3:::[a-z0-9.-]{3,63}(\/\S*)?$/;

export function defaultLogFields(isTransitGateway: boolean): readonly string[] {
  return isTransitGateway ? TRANSIT_GATEWAY_LOG_FIELDS : DEFAULT_LOG_FIELDS;
}

export function createFlowLogDraft(roleName: string, isTransitGateway = false): FlowLogDraft {
  return {
    trafficType: 'ALL',
    maxAggregationInterval: 600,
    destinationType: 'cloud-watch-logs',
    logGroupName: '',
    role: { mode: 'new', roleName },
    bucketArn: '',
    fileFormat: 'plain-text',
    hiveCompatiblePartitions: false,
    perHourPartition: false,
    isCustomFormat: false,
    fields: defaultLogFields(isTransitGateway),
  };
}

function logGroupError(name: string): string | undefined {
  if (!name) return 'Choose a log group or enter a name.';
  if (LOG_GROUP_NAME_PATTERN.test(name)) return undefined;
  return 'Use up to 512 letters, numbers and the characters . _ - / #';
}

function bucketError(bucketArn: string): string | undefined {
  if (!bucketArn) return 'Choose an S3 bucket or enter its ARN.';
  if (BUCKET_ARN_PATTERN.test(bucketArn)) return undefined;
  return 'Enter the ARN of a bucket, such as arn:aws:s3:::my-bucket/folder/.';
}

export function validateFlowLog(draft: FlowLogDraft): FlowLogErrors {
  const fields =
    draft.isCustomFormat && draft.fields.length === 0 ? 'Choose at least one field.' : undefined;
  if (draft.destinationType === 's3') {
    return { bucketArn: bucketError(draft.bucketArn.trim()), fields };
  }
  return {
    logGroupName: logGroupError(draft.logGroupName.trim()),
    role: serviceRoleError(draft.role) ?? undefined,
    fields,
  };
}

function toDestination(draft: FlowLogDraft): FlowLogDestination {
  if (draft.destinationType === 's3') {
    return {
      type: 's3',
      bucketArn: draft.bucketArn.trim(),
      fileFormat: draft.fileFormat,
      hiveCompatiblePartitions: draft.hiveCompatiblePartitions,
      perHourPartition: draft.perHourPartition,
    };
  }
  return {
    type: 'cloud-watch-logs',
    logGroupName: draft.logGroupName.trim(),
    role:
      draft.role.mode === 'new'
        ? { newRoleName: draft.role.roleName }
        : { roleArn: draft.role.roleArn ?? '' },
  };
}

function toLogFormatInput(draft: FlowLogDraft, isTransitGateway: boolean): string | undefined {
  if (draft.isCustomFormat) return toLogFormat(draft.fields);
  // The default of the emulator is the one of a VPC, which has no field of a transit gateway
  return isTransitGateway ? toLogFormat(TRANSIT_GATEWAY_LOG_FIELDS) : undefined;
}

/** Call it with a valid draft only. */
export function toCreateFlowLogInput(
  draft: FlowLogDraft,
  resourceIds: readonly string[],
  nameAndTags: Pick<CreateFlowLogInput, 'name' | 'tags'>,
): CreateFlowLogInput {
  const { isTransitGateway } = resourceKindOf(resourceIds);
  return {
    ...nameAndTags,
    resourceIds: [...resourceIds],
    trafficType: isTransitGateway ? undefined : draft.trafficType,
    maxAggregationInterval: isTransitGateway
      ? TRANSIT_GATEWAY_INTERVAL
      : draft.maxAggregationInterval,
    destination: toDestination(draft),
    logFormat: toLogFormatInput(draft, isTransitGateway),
  };
}
