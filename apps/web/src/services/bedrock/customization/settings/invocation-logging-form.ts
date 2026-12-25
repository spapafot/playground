import { serviceRoleError, type ServiceRoleChoice } from '../../../../components/service-role';
import { isS3Uri } from '../../components/s3-location';
import type { InvocationLogging, InvocationLoggingDataTypes } from '../customization-types';

export type LoggingDestination = 's3' | 'cloudWatch' | 'both';

export const LOGGING_ROLE_NAME_PREFIX = 'AmazonBedrockLoggingRole';

export interface InvocationLoggingFormValues {
  enabled: boolean;
  dataTypes: InvocationLoggingDataTypes;
  destination: LoggingDestination;
  s3Uri: string;
  logGroupName: string | null;
  serviceRole: ServiceRoleChoice;
  largeDataS3Uri: string;
}

export interface InvocationLoggingFormErrors {
  s3Uri: string | null;
  logGroupName: string | null;
  serviceRole: string | null;
  largeDataS3Uri: string | null;
}

/** The console starts with every data type the form shows; audio is not in the form. */
const DEFAULT_DATA_TYPES: InvocationLoggingDataTypes = {
  text: true,
  image: true,
  embedding: true,
  video: true,
  audio: false,
};

const NO_ERRORS: InvocationLoggingFormErrors = {
  s3Uri: null,
  logGroupName: null,
  serviceRole: null,
  largeDataS3Uri: null,
};

const S3_URI_ERROR = 'Enter an S3 URI such as s3://bucket/prefix.';

export function usesS3(destination: LoggingDestination): boolean {
  return destination !== 'cloudWatch';
}

export function usesCloudWatch(destination: LoggingDestination): boolean {
  return destination !== 's3';
}

function destinationOf(config: InvocationLogging): LoggingDestination {
  if (config.s3Uri && config.cloudWatch) return 'both';
  return config.cloudWatch ? 'cloudWatch' : 's3';
}

/** The form for the saved configuration, or for logging that is off. */
export function toFormValues(
  config: InvocationLogging | null,
  defaultRoleName: string,
): InvocationLoggingFormValues {
  const newRole: ServiceRoleChoice = { mode: 'new', roleName: defaultRoleName };
  if (!config) {
    return {
      enabled: false,
      dataTypes: DEFAULT_DATA_TYPES,
      destination: 's3',
      s3Uri: '',
      logGroupName: null,
      serviceRole: newRole,
      largeDataS3Uri: '',
    };
  }
  return {
    enabled: true,
    dataTypes: config.dataTypes,
    destination: destinationOf(config),
    s3Uri: config.s3Uri ?? '',
    logGroupName: config.cloudWatch?.logGroupName ?? null,
    serviceRole: config.cloudWatch
      ? { mode: 'existing', roleArn: config.cloudWatch.roleArn }
      : newRole,
    largeDataS3Uri: config.cloudWatch?.largeDataS3Uri ?? '',
  };
}

function logLocationError(uri: string): string | null {
  if (!uri) return 'Enter the S3 location for the logs.';
  return isS3Uri(uri) ? null : S3_URI_ERROR;
}

/** A stored value that the user leaves alone passes, also when the form would refuse it. */
export function validateLoggingForm(
  values: InvocationLoggingFormValues,
  openedWith?: InvocationLoggingFormValues,
): InvocationLoggingFormErrors {
  if (!values.enabled) return NO_ERRORS;
  const s3 = usesS3(values.destination);
  const cloudWatch = usesCloudWatch(values.destination);
  const isStored = (field: 's3Uri' | 'largeDataS3Uri') =>
    values[field] !== '' && values[field] === openedWith?.[field];
  return {
    s3Uri: s3 && !isStored('s3Uri') ? logLocationError(values.s3Uri) : null,
    logGroupName: cloudWatch && !values.logGroupName ? 'Choose a log group.' : null,
    serviceRole: cloudWatch ? serviceRoleError(values.serviceRole) : null,
    largeDataS3Uri:
      cloudWatch &&
      values.largeDataS3Uri &&
      !isStored('largeDataS3Uri') &&
      !isS3Uri(values.largeDataS3Uri)
        ? S3_URI_ERROR
        : null,
  };
}

export function hasLoggingFormErrors(errors: InvocationLoggingFormErrors): boolean {
  return Object.values(errors).some((error) => error !== null);
}

/** What PUT /invocation-logging takes; roleArn is the resolved role of a CloudWatch destination. */
export function toInvocationLogging(
  values: InvocationLoggingFormValues,
  roleArn: string | null,
): InvocationLogging {
  const cloudWatch = usesCloudWatch(values.destination) && values.logGroupName && roleArn;
  return {
    s3Uri: usesS3(values.destination) ? values.s3Uri : null,
    cloudWatch: cloudWatch
      ? {
          logGroupName: values.logGroupName ?? '',
          roleArn,
          largeDataS3Uri: values.largeDataS3Uri || null,
        }
      : null,
    dataTypes: values.dataTypes,
  };
}

/** "Save settings" stays disabled until the form differs from the saved state. */
export function isSameForm(
  first: InvocationLoggingFormValues,
  second: InvocationLoggingFormValues,
): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}
