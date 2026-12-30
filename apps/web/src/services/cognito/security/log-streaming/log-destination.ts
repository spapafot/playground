import { cloudwatchPaths } from '../../../cloudwatch/cloudwatch-paths';
import { resourceHref, resourceNameFromArn } from '../../../resource-pages';
import { s3Paths } from '../../../s3/s3-paths';
import type { LogDestination, LogDestinationType } from '../security-types';

export const DESTINATION_LABELS: Record<LogDestinationType, string> = {
  LOG_GROUP: 'CloudWatch log group',
  FIREHOSE_STREAM: 'Amazon Data Firehose stream',
  S3_BUCKET: 'S3 bucket',
};
export const DESTINATION_TYPES = Object.keys(DESTINATION_LABELS) as LogDestinationType[];

const LOG_GROUP_MARKER = ':log-group:';
const BUCKET_MARKER = ':s3:::';
const FIREHOSE_ARN_PATTERN = /^arn:[^:]+:firehose:[^:]+:\d{12}:deliverystream\/[\w.-]{1,64}$/;

/** CloudWatch Logs lists its ARNs with ":*" at the end, which Cognito refuses. */
export function toLogGroupDestinationArn(arn: string): string {
  return arn.replace(/:\*$/, '');
}

/** The name of the resource, and its page when Playground has one. */
export function describeDestination({ type, arn }: LogDestination): {
  name: string;
  href?: string;
} {
  if (type === 'LOG_GROUP') {
    const name = arn.split(LOG_GROUP_MARKER)[1] ?? arn;
    return { name, href: cloudwatchPaths.logGroup(name) };
  }
  if (type === 'S3_BUCKET') {
    const name = arn.split(BUCKET_MARKER)[1] ?? arn;
    return { name, href: s3Paths.bucket(name) };
  }
  return { name: resourceNameFromArn(arn), href: resourceHref(arn) ?? undefined };
}

const MISSING_TEXT: Record<LogDestinationType, string> = {
  LOG_GROUP: 'Choose a log group.',
  FIREHOSE_STREAM: 'Choose a stream or enter its ARN.',
  S3_BUCKET: 'Choose a bucket.',
};

export function validateDestination({ type, arn }: LogDestination): string | undefined {
  if (arn === '') return MISSING_TEXT[type];
  if (type === 'FIREHOSE_STREAM' && !FIREHOSE_ARN_PATTERN.test(arn)) {
    return 'Enter an ARN such as arn:aws:firehose:us-east-1:000000000000:deliverystream/my-stream.';
  }
  return undefined;
}
