import { validateNamespace } from '../service-connect/service-connect-model';
import type {
  ClusterDetail,
  ClusterSettingsInput,
  ContainerInsights,
  ExecuteCommandLogging,
} from './clusters-types';

const CLUSTER_NAME_PATTERN = /^[a-zA-Z0-9_-]{1,255}$/;

export const CLUSTER_NAME_CONSTRAINT =
  'Cluster name must be 1 to 255 characters. Valid characters are a-z, A-Z, 0-9, hyphens (-), and underscores (_).';

/** The Service Connect defaults, Monitoring and Encryption sections, shared by Create cluster and Update cluster. */
export interface ClusterSettingsValues {
  containerInsights: ContainerInsights;
  executeCommandKmsKeyId: string;
  executeCommandLogging: ExecuteCommandLogging;
  cloudWatchLogGroupName: string;
  s3BucketName: string;
  s3KeyPrefix: string;
  managedStorageKmsKeyId: string;
  fargateEphemeralStorageKmsKeyId: string;
  defaultNamespace: string;
}

export const DEFAULT_CLUSTER_SETTINGS: ClusterSettingsValues = {
  // Convention: the account setting is off by default, as the capture's description says
  containerInsights: 'disabled',
  executeCommandKmsKeyId: '',
  executeCommandLogging: 'DEFAULT',
  cloudWatchLogGroupName: '',
  s3BucketName: '',
  s3KeyPrefix: '',
  managedStorageKmsKeyId: '',
  fargateEphemeralStorageKmsKeyId: '',
  defaultNamespace: '',
};

export function validateClusterName(name: string): string | null {
  if (!name) return 'Enter a cluster name.';
  return CLUSTER_NAME_PATTERN.test(name) ? null : CLUSTER_NAME_CONSTRAINT;
}

/** Override logging needs somewhere to send the logs. */
export function validateExecuteCommandLogging(values: ClusterSettingsValues): string | null {
  if (values.executeCommandLogging !== 'OVERRIDE') return null;
  const hasTarget = values.cloudWatchLogGroupName.trim() || values.s3BucketName.trim();
  return hasTarget ? null : 'Enter a CloudWatch log group, an Amazon S3 bucket, or both.';
}

/** A default namespace is optional, but a name with a space in it is refused by Cloud Map. */
export function validateDefaultNamespace(values: ClusterSettingsValues): string | null {
  return values.defaultNamespace.trim()
    ? (validateNamespace(values.defaultNamespace) ?? null)
    : null;
}

function optional(value: string): string | null {
  return value.trim() || null;
}

function isInsights(value: string | null): value is ContainerInsights {
  return value === 'enhanced' || value === 'enabled' || value === 'disabled';
}

export function toClusterSettingsInput(values: ClusterSettingsValues): ClusterSettingsInput {
  const isOverride = values.executeCommandLogging === 'OVERRIDE';
  const managedStorageKmsKeyId = optional(values.managedStorageKmsKeyId);
  const ephemeralKmsKeyId = optional(values.fargateEphemeralStorageKmsKeyId);
  return {
    containerInsights: values.containerInsights,
    executeCommand: {
      kmsKeyId: optional(values.executeCommandKmsKeyId),
      logging: values.executeCommandLogging,
      cloudWatchLogGroupName: isOverride ? optional(values.cloudWatchLogGroupName) : null,
      s3BucketName: isOverride ? optional(values.s3BucketName) : null,
      s3KeyPrefix: isOverride ? optional(values.s3KeyPrefix) : null,
    },
    managedStorage:
      managedStorageKmsKeyId || ephemeralKmsKeyId
        ? { kmsKeyId: managedStorageKmsKeyId, fargateEphemeralStorageKmsKeyId: ephemeralKmsKeyId }
        : null,
    defaultNamespace: optional(values.defaultNamespace),
  };
}

export function fromClusterDetail(cluster: ClusterDetail): ClusterSettingsValues {
  const executeCommand = cluster.executeCommand;
  return {
    containerInsights: isInsights(cluster.containerInsights)
      ? cluster.containerInsights
      : 'disabled',
    executeCommandKmsKeyId: executeCommand?.kmsKeyId ?? '',
    executeCommandLogging: executeCommand?.logging ?? 'DEFAULT',
    cloudWatchLogGroupName: executeCommand?.cloudWatchLogGroupName ?? '',
    s3BucketName: executeCommand?.s3BucketName ?? '',
    s3KeyPrefix: executeCommand?.s3KeyPrefix ?? '',
    managedStorageKmsKeyId: cluster.managedStorage?.kmsKeyId ?? '',
    fargateEphemeralStorageKmsKeyId: cluster.managedStorage?.fargateEphemeralStorageKmsKeyId ?? '',
    defaultNamespace: cluster.defaultNamespace ?? '',
  };
}
