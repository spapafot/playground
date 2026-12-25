import type { FunctionConfiguration as LambdaFunctionConfiguration } from '@aws-sdk/client-lambda';
import { LATEST_VERSION, normalizeLambdaDate } from '../lambda-common.js';

const LOG_GROUP_PREFIX = '/aws/lambda/';

export interface FunctionSummary {
  functionName: string;
  functionArn: string;
  /** Null for container image functions. */
  runtime: string | null;
  description: string;
  packageType: string;
  /** ISO 8601. */
  lastModified: string | null;
  handler: string | null;
  architectures: string[];
  memorySize: number;
  timeout: number;
  codeSize: number;
  role: string;
}

export interface FunctionLayer {
  /** The ARN of one layer version. */
  arn: string;
  codeSize: number;
}

export interface FunctionVpc {
  vpcId: string;
  subnetIds: string[];
  securityGroupIds: string[];
}

export interface FunctionFileSystem {
  /** An access point of EFS or S3 Files. */
  arn: string;
  localMountPath: string;
}

export interface DurableSettings {
  executionTimeout: number;
  retentionPeriodInDays: number;
}

export interface FunctionConfiguration extends FunctionSummary {
  /** "$LATEST" or a published version number. */
  version: string;
  codeSha256: string;
  ephemeralStorageSize: number;
  environment: Record<string, string>;
  /** The customer managed key for the environment variables; null for the AWS managed key. */
  kmsKeyArn: string | null;
  state: string | null;
  stateReason: string | null;
  lastUpdateStatus: string | null;
  lastUpdateStatusReason: string | null;
  revisionId: string | null;
  logGroup: string;
  logFormat: string | null;
  /** Null while the log format is text, which has no levels. */
  applicationLogLevel: string | null;
  systemLogLevel: string | null;
  snapStart: string | null;
  /** "Active" sends traces to X-Ray. */
  tracingMode: string | null;
  layers: FunctionLayer[];
  /** Null when the function is not connected to a VPC. */
  vpc: FunctionVpc | null;
  fileSystems: FunctionFileSystem[];
  /** Null when the function is not durable. */
  durable: DurableSettings | null;
  tenantIsolationMode: string | null;
  /** Set when the function runs on an EC2 capacity provider. */
  capacityProviderArn: string | null;
  runtimeVersionArn: string | null;
}

export interface FunctionDetail extends FunctionConfiguration {
  /** Null when the function has no URL, and for published versions. */
  functionUrl: string | null;
}

export function toFunctionSummary(configuration: LambdaFunctionConfiguration): FunctionSummary {
  return {
    functionName: configuration.FunctionName ?? '',
    functionArn: configuration.FunctionArn ?? '',
    runtime: configuration.Runtime ?? null,
    description: configuration.Description ?? '',
    packageType: configuration.PackageType ?? 'Zip',
    lastModified: normalizeLambdaDate(configuration.LastModified),
    handler: configuration.Handler ?? null,
    architectures: configuration.Architectures ?? [],
    memorySize: configuration.MemorySize ?? 0,
    timeout: configuration.Timeout ?? 0,
    codeSize: configuration.CodeSize ?? 0,
    role: configuration.Role ?? '',
  };
}

/** A function that left its VPC keeps a VpcConfig with empty lists. */
function toVpc({ VpcConfig: vpc }: LambdaFunctionConfiguration): FunctionVpc | null {
  if (!vpc?.SubnetIds?.length) return null;
  return {
    vpcId: vpc.VpcId ?? '',
    subnetIds: vpc.SubnetIds,
    securityGroupIds: vpc.SecurityGroupIds ?? [],
  };
}

function toDurable({ DurableConfig: durable }: LambdaFunctionConfiguration) {
  if (!durable) return null;
  return {
    executionTimeout: durable.ExecutionTimeout ?? 0,
    retentionPeriodInDays: durable.RetentionPeriodInDays ?? 0,
  };
}

export function toFunctionConfiguration(
  configuration: LambdaFunctionConfiguration,
): FunctionConfiguration {
  const summary = toFunctionSummary(configuration);
  const logging = configuration.LoggingConfig;
  return {
    ...summary,
    version: configuration.Version ?? LATEST_VERSION,
    codeSha256: configuration.CodeSha256 ?? '',
    ephemeralStorageSize: configuration.EphemeralStorage?.Size ?? 0,
    environment: configuration.Environment?.Variables ?? {},
    kmsKeyArn: configuration.KMSKeyArn || null,
    state: configuration.State ?? null,
    stateReason: configuration.StateReason ?? null,
    lastUpdateStatus: configuration.LastUpdateStatus ?? null,
    lastUpdateStatusReason: configuration.LastUpdateStatusReason ?? null,
    revisionId: configuration.RevisionId ?? null,
    logGroup: logging?.LogGroup ?? `${LOG_GROUP_PREFIX}${summary.functionName}`,
    logFormat: logging?.LogFormat ?? null,
    applicationLogLevel: logging?.ApplicationLogLevel ?? null,
    systemLogLevel: logging?.SystemLogLevel ?? null,
    snapStart: configuration.SnapStart?.ApplyOn ?? null,
    tracingMode: configuration.TracingConfig?.Mode ?? null,
    layers: (configuration.Layers ?? []).map((layer) => ({
      arn: layer.Arn ?? '',
      codeSize: layer.CodeSize ?? 0,
    })),
    vpc: toVpc(configuration),
    fileSystems: (configuration.FileSystemConfigs ?? []).map((fileSystem) => ({
      arn: fileSystem.Arn ?? '',
      localMountPath: fileSystem.LocalMountPath ?? '',
    })),
    durable: toDurable(configuration),
    tenantIsolationMode: configuration.TenancyConfig?.TenantIsolationMode ?? null,
    capacityProviderArn:
      configuration.CapacityProviderConfig?.LambdaManagedInstancesCapacityProviderConfig
        ?.CapacityProviderArn ?? null,
    runtimeVersionArn: configuration.RuntimeVersionConfig?.RuntimeVersionArn ?? null,
  };
}
