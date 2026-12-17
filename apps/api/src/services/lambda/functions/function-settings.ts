import type { UpdateFunctionConfigurationCommandInput } from '@aws-sdk/client-lambda';
import { z } from 'zod';
import { roleArnSchema } from '../execution-role/new-role.js';
import { arnSchema, MAX_DESCRIPTION_LENGTH } from '../lambda-common.js';
import { SUPPORTED_RUNTIMES } from './default-code.js';

const MIN_MEMORY_MB = 128;
const MAX_MEMORY_MB = 10240;
const MIN_EPHEMERAL_STORAGE_MB = 512;
const MAX_EPHEMERAL_STORAGE_MB = 10240;
const MAX_TIMEOUT_SECONDS = 900;
const MAX_HANDLER_LENGTH = 128;
const MAX_LAYERS = 5;
const MAX_LOG_GROUP_LENGTH = 512;
/** A durable execution can run for up to 366 days. */
const MAX_DURABLE_TIMEOUT_SECONDS = 31_622_400;
const MAX_DURABLE_RETENTION_DAYS = 90;
// Lambda's rule for environment variable keys: a letter, then letters, digits or underscores
const ENVIRONMENT_KEY_PATTERN = /^[a-zA-Z]\w+$/;
const LOG_GROUP_PATTERN = /^[\w.\-/#]+$/;
const EFS_ACCESS_POINT_PATTERN = /^arn:[^:]+:elasticfilesystem:.+:access-point\/fsap-[0-9a-f]+$/;
const MOUNT_PATH_PATTERN = /^\/mnt\/[A-Za-z0-9-_.]+$/;

export const runtimeSchema = z.enum(SUPPORTED_RUNTIMES);

export const vpcSchema = z.object({
  subnetIds: z.array(z.string().startsWith('subnet-')).min(1),
  securityGroupIds: z.array(z.string().startsWith('sg-')).min(1),
});

export const durableSchema = z.object({
  executionTimeout: z.number().int().min(1).max(MAX_DURABLE_TIMEOUT_SECONDS),
  retentionPeriodInDays: z.number().int().min(1).max(MAX_DURABLE_RETENTION_DAYS),
});

const fileSystemSchema = z.object({
  arn: z.string().regex(EFS_ACCESS_POINT_PATTERN, 'Enter the ARN of an EFS access point'),
  localMountPath: z.string().regex(MOUNT_PATH_PATTERN, 'The path starts with /mnt/'),
});

const loggingSchema = z
  .object({
    logFormat: z.enum(['Text', 'JSON']),
    applicationLogLevel: z.enum(['TRACE', 'DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL']).optional(),
    systemLogLevel: z.enum(['DEBUG', 'INFO', 'WARN']).optional(),
    logGroup: z.string().min(1).max(MAX_LOG_GROUP_LENGTH).regex(LOG_GROUP_PATTERN),
  })
  .refine(
    (logging) =>
      logging.logFormat === 'JSON' || (!logging.applicationLogLevel && !logging.systemLogLevel),
    { message: 'Log levels need the JSON log format' },
  );

/** Every function setting the console can change; null removes a setting. */
export const functionSettingsSchema = z.object({
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  memorySize: z.number().int().min(MIN_MEMORY_MB).max(MAX_MEMORY_MB).optional(),
  timeout: z.number().int().min(1).max(MAX_TIMEOUT_SECONDS).optional(),
  ephemeralStorageSize: z
    .number()
    .int()
    .min(MIN_EPHEMERAL_STORAGE_MB)
    .max(MAX_EPHEMERAL_STORAGE_MB)
    .optional(),
  role: roleArnSchema.optional(),
  environment: z
    .record(
      z
        .string()
        .regex(ENVIRONMENT_KEY_PATTERN, 'Keys start with a letter and use letters, digits and _'),
      z.string(),
    )
    .optional(),
  kmsKeyArn: arnSchema.nullable().optional(),
  runtime: runtimeSchema.optional(),
  handler: z.string().min(1).max(MAX_HANDLER_LENGTH).optional(),
  snapStart: z.enum(['PublishedVersions', 'None']).optional(),
  tracingMode: z.enum(['Active', 'PassThrough']).optional(),
  logging: loggingSchema.optional(),
  layers: z.array(arnSchema).max(MAX_LAYERS).optional(),
  vpc: vpcSchema.nullable().optional(),
  fileSystem: fileSystemSchema.nullable().optional(),
  durable: durableSchema.optional(),
});

export type FunctionSettingsInput = z.infer<typeof functionSettingsSchema>;

/** Wraps a value that was given, so that undefined still means "leave as it is". */
function mapDefined<Value, Result>(
  value: Value | undefined,
  map: (value: Value) => Result,
): Result | undefined {
  return value === undefined ? undefined : map(value);
}

/** The same fields serve CreateFunction and UpdateFunctionConfiguration. */
export function toSettingsParameters(
  input: FunctionSettingsInput,
): Omit<UpdateFunctionConfigurationCommandInput, 'FunctionName'> {
  return {
    Description: input.description,
    MemorySize: input.memorySize,
    Timeout: input.timeout,
    EphemeralStorage: mapDefined(input.ephemeralStorageSize, (size) => ({ Size: size })),
    Role: input.role,
    Environment: mapDefined(input.environment, (variables) => ({ Variables: variables })),
    // An empty ARN goes back to the AWS managed key
    KMSKeyArn: mapDefined(input.kmsKeyArn, (arn) => arn ?? ''),
    Runtime: input.runtime,
    Handler: input.handler,
    SnapStart: mapDefined(input.snapStart, (applyOn) => ({ ApplyOn: applyOn })),
    TracingConfig: mapDefined(input.tracingMode, (mode) => ({ Mode: mode })),
    LoggingConfig: mapDefined(input.logging, (logging) => ({
      LogFormat: logging.logFormat,
      ApplicationLogLevel: logging.applicationLogLevel,
      SystemLogLevel: logging.systemLogLevel,
      LogGroup: logging.logGroup,
    })),
    Layers: input.layers,
    // Empty lists take the function out of its VPC
    VpcConfig: mapDefined(input.vpc, (vpc) => ({
      SubnetIds: vpc?.subnetIds ?? [],
      SecurityGroupIds: vpc?.securityGroupIds ?? [],
    })),
    FileSystemConfigs: mapDefined(input.fileSystem, (fileSystem) =>
      fileSystem ? [{ Arn: fileSystem.arn, LocalMountPath: fileSystem.localMountPath }] : [],
    ),
    DurableConfig: mapDefined(input.durable, (durable) => ({
      ExecutionTimeout: durable.executionTimeout,
      RetentionPeriodInDays: durable.retentionPeriodInDays,
    })),
  };
}
