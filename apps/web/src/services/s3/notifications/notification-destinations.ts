import { request } from '../../../api/client';
import type { NotificationDestinationType } from '../s3-types';

export interface DestinationTypeOption {
  value: NotificationDestinationType;
  label: string;
  description: string;
}

export const DESTINATION_TYPES: DestinationTypeOption[] = [
  {
    value: 'lambda',
    label: 'Lambda function',
    description: 'Run a Lambda function script based on S3 events.',
  },
  {
    value: 'sns',
    label: 'SNS topic',
    description: 'Fanout messages to systems for parallel processing or directly to people.',
  },
  {
    value: 'sqs',
    label: 'SQS queue',
    description: 'Send notifications to an SQS queue to be read by a server.',
  },
];

export function formatDestinationType(type: NotificationDestinationType): string {
  return DESTINATION_TYPES.find((option) => option.value === type)?.label ?? type;
}

/** The resource name at the end of an ARN, which is what the console shows. */
export function getArnName(arn: string): string {
  return arn.slice(arn.lastIndexOf(':') + 1);
}

export interface DestinationOption {
  name: string;
  arn: string;
}

interface NamedResource extends DestinationOption {
  type: string;
}

// S3 delivers to standard topics and queues only
function withoutFifo(resources: NamedResource[]): DestinationOption[] {
  return resources.filter((resource) => resource.type !== 'FIFO');
}

export async function listTopicOptions(): Promise<DestinationOption[]> {
  return withoutFifo((await request<{ topics: NamedResource[] }>('/sns/topics')).topics);
}

export async function listQueueOptions(): Promise<DestinationOption[]> {
  return withoutFifo((await request<{ queues: NamedResource[] }>('/sqs/queues')).queues);
}
