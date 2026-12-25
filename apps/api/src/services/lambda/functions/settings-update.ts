import type {
  FunctionConfiguration as LambdaFunctionConfiguration,
  UpdateFunctionConfigurationCommandInput,
} from '@aws-sdk/client-lambda';
import { z } from 'zod';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { arnSchema } from '../lambda-common.js';
import { type FunctionConfiguration, toFunctionConfiguration } from './function-mappers.js';
import {
  environmentSchema,
  functionSettingsSchema,
  toSettingsParameters,
} from './function-settings.js';

const MAX_LOG_GROUP_LENGTH = 512;
const LOG_GROUP_PATTERN = /^[\w.\-/#]+$/;

const loggingChangesSchema = z
  .object({
    logFormat: z.enum(['Text', 'JSON']),
    applicationLogLevel: z.enum(['TRACE', 'DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL']),
    systemLogLevel: z.enum(['DEBUG', 'INFO', 'WARN']),
    logGroup: z.string().min(1).max(MAX_LOG_GROUP_LENGTH).regex(LOG_GROUP_PATTERN),
  })
  .partial()
  .refine(
    (logging) =>
      logging.logFormat !== 'Text' || (!logging.applicationLogLevel && !logging.systemLogLevel),
    { message: 'Log levels need the JSON log format' },
  );

/** The settings that only fit the state of the page, such as those that Lambda replaces, as GET /functions/:name answers them. */
const loadedSettingsSchema: z.ZodType<
  Partial<Pick<FunctionConfiguration, 'layers' | 'vpc' | 'fileSystems' | 'logFormat'>>
> = z
  .object({
    layers: z.array(z.object({ arn: z.string(), codeSize: z.number() })),
    vpc: z
      .object({
        vpcId: z.string(),
        subnetIds: z.array(z.string()),
        securityGroupIds: z.array(z.string()),
      })
      .nullable(),
    fileSystems: z.array(z.object({ arn: z.string(), localMountPath: z.string() })),
    // Only JSON logs have levels, so new levels belong to the format that the page showed
    logFormat: z.string().nullable(),
  })
  .partial();

/**
 * A change of an existing function. Environment variables and logging hold only what the user
 * changed. `loaded` is what the page was opened with, for the settings that it replaces.
 */
export const settingsUpdateSchema = functionSettingsSchema.extend({
  environmentChanges: z
    .object({ changed: environmentSchema, removedKeys: z.array(z.string()) })
    .optional(),
  addedLayer: arnSchema.optional(),
  logging: loggingChangesSchema.optional(),
  loaded: loadedSettingsSchema.optional(),
});

export type SettingsUpdateInput = z.infer<typeof settingsUpdateSchema>;

const LOADED_SETTING_NAMES = {
  layers: 'layers',
  vpc: 'VPC settings',
  fileSystems: 'file system',
  logFormat: 'log format',
} as const;

/** Refuses a save that would put back the settings of an old page. */
export function assertLoadedSettings(
  functionName: string,
  loaded: SettingsUpdateInput['loaded'],
  current: LambdaFunctionConfiguration,
): void {
  if (!loaded) return;
  const configuration = toFunctionConfiguration(current);
  for (const key of Object.keys(LOADED_SETTING_NAMES) as (keyof typeof LOADED_SETTING_NAMES)[]) {
    assertLoadedState(
      `The ${LOADED_SETTING_NAMES[key]} of ${functionName}`,
      loaded[key],
      configuration[key],
    );
  }
}

function updatedEnvironment(
  { environment, environmentChanges }: SettingsUpdateInput,
  current: LambdaFunctionConfiguration,
): Record<string, string> | undefined {
  if (!environmentChanges) return environment;
  const removedKeys = new Set(environmentChanges.removedKeys);
  const kept = Object.entries(current.Environment?.Variables ?? {}).filter(
    ([key]) => !removedKeys.has(key),
  );
  return { ...Object.fromEntries(kept), ...environmentChanges.changed };
}

function updatedLayers(
  { layers, addedLayer }: SettingsUpdateInput,
  current: LambdaFunctionConfiguration,
): string[] | undefined {
  if (!addedLayer) return layers;
  const currentArns = (current.Layers ?? []).flatMap(({ Arn }) => (Arn ? [Arn] : []));
  return [...new Set([...currentArns, addedLayer])];
}

type LoggingConfig = UpdateFunctionConfigurationCommandInput['LoggingConfig'];

/** Lambda resets every logging field that a request leaves out. */
function updatedLogging(
  { logging }: SettingsUpdateInput,
  { LoggingConfig: current = {} }: LambdaFunctionConfiguration,
): LoggingConfig {
  if (!logging) return undefined;
  const LogFormat = logging.logFormat ?? current.LogFormat;
  // Text logs have no levels. A level that the user chose still goes to Lambda, which refuses it
  const currentLevels = LogFormat === 'JSON' ? current : {};
  return {
    LogFormat,
    ApplicationLogLevel: logging.applicationLogLevel ?? currentLevels.ApplicationLogLevel,
    SystemLogLevel: logging.systemLogLevel ?? currentLevels.SystemLogLevel,
    LogGroup: logging.logGroup ?? current.LogGroup,
  };
}

/** The request that changes only what the user changed, whatever else was set meanwhile. */
export function toUpdateParameters(
  input: SettingsUpdateInput,
  current: LambdaFunctionConfiguration,
): Omit<UpdateFunctionConfigurationCommandInput, 'FunctionName'> {
  const parameters = toSettingsParameters({
    ...input,
    environment: updatedEnvironment(input, current),
    layers: updatedLayers(input, current),
  });
  const [fileSystem] = parameters.FileSystemConfigs ?? [];
  const currentFileSystem = current.FileSystemConfigs?.find(({ Arn }) => Arn === fileSystem?.Arn);
  return {
    ...parameters,
    LoggingConfig: updatedLogging(input, current),
    // The form has no field for IPv6 and S3 Files, and Lambda resets what a request leaves out
    VpcConfig: input.vpc
      ? {
          ...parameters.VpcConfig,
          Ipv6AllowedForDualStack: current.VpcConfig?.Ipv6AllowedForDualStack,
        }
      : parameters.VpcConfig,
    FileSystemConfigs: fileSystem
      ? [{ ...fileSystem, S3FilesConfig: currentFileSystem?.S3FilesConfig }]
      : parameters.FileSystemConfigs,
  };
}
