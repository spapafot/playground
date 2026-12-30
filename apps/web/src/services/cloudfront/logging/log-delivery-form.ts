import { errorsOfChanges, type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import type {
  LogDelivery,
  LogDeliveryInput,
  LogDeliverySettings,
  LogOutputFormat,
} from '../cloudfront-types';
import { reapplyNames } from '../forms/reapply-names';
import { bucketOf, DEFAULT_LOG_FIELDS, delimiterLabelOf } from './log-format';

export const DEFAULT_SUFFIX_PATH = '{region}/{distribution_id}/{yyyy}/{MM}/{dd}/{HH}/';
export const MAX_SUFFIX_PATH_LENGTH = 256;
/** CloudFront writes them into every record. */
const MANDATORY_FIELDS = ['date', 'time'];
/** AWS replaces these, and the emulator leaves them as they are. */
const UNREPLACED_VARIABLE = /\{(?:DistributionId|distributionid)\}/;

export interface LogDeliveryErrors {
  bucketName?: string;
  fields?: string;
  suffixPath?: string;
}

/** A record of the other formats is a line, whose fields need something between them. */
export function hasDelimiter(format: LogOutputFormat): boolean {
  return format !== 'json' && format !== 'parquet';
}

export function toLogInput(delivery: LogDelivery | undefined): LogDeliveryInput | undefined {
  return (
    delivery && {
      ...bucketOf(delivery),
      outputFormat: delivery.outputFormat ?? 'w3c',
      fields: delivery.fields,
      fieldDelimiter: delivery.fieldDelimiter,
      suffixPath: delivery.suffixPath,
      isHiveCompatible: delivery.isHiveCompatible,
    }
  );
}

export function toLogValues(settings: LogDeliveryInput | undefined): LogDeliveryInput {
  return (
    settings ?? {
      bucketName: '',
      prefix: '',
      outputFormat: 'json',
      fields: [...DEFAULT_LOG_FIELDS],
      fieldDelimiter: '\t',
      suffixPath: '',
      isHiveCompatible: false,
    }
  );
}

/** The bucket's name and the prefix have one slash between them, however it was typed. */
export function fromLogValues(values: LogDeliveryInput): LogDeliveryInput {
  return {
    ...values,
    prefix: values.prefix.trim().replace(/^\/+|\/+$/g, ''),
    fieldDelimiter: hasDelimiter(values.outputFormat) ? values.fieldDelimiter : '',
  };
}

/** Where the logs go and their format are settled once the destination is there. */
export function toDeliverySettings({
  fields,
  fieldDelimiter,
  suffixPath,
  isHiveCompatible,
}: LogDeliveryInput): LogDeliverySettings {
  return { fields, fieldDelimiter, suffixPath, isHiveCompatible };
}

export function validateLogDelivery(
  values: LogDeliveryInput,
  opened: LogDeliveryInput | undefined,
): LogDeliveryErrors {
  const errors: LogDeliveryErrors = {
    ...(!values.bucketName && { bucketName: 'Choose a bucket.' }),
    ...(!MANDATORY_FIELDS.every((field) => values.fields.includes(field)) && {
      fields: 'Every record needs the fields date and time.',
    }),
    ...(values.suffixPath.length > MAX_SUFFIX_PATH_LENGTH && {
      suffixPath: `Enter up to ${MAX_SUFFIX_PATH_LENGTH} characters.`,
    }),
  };
  return errorsOfChanges(errors, values, opened);
}

export function suffixPathWarning(suffixPath: string): string | undefined {
  const variable = UNREPLACED_VARIABLE.exec(suffixPath)?.[0];
  return (
    variable &&
    `The emulator does not replace ${variable}. Use {distribution_id} to get the ID of the distribution here.`
  );
}

/** CloudWatch Logs takes the same destination twice, and then writes every record twice. */
export function isSameDestination(delivery: LogDelivery, values: LogDeliveryInput): boolean {
  const { bucketName, prefix } = bucketOf(delivery);
  return (
    delivery.kind === 'S3' &&
    delivery.outputFormat === values.outputFormat &&
    bucketName === values.bucketName &&
    prefix === fromLogValues(values).prefix
  );
}

export function reapplyLogDelivery(
  opened: LogDeliveryInput,
  current: LogDeliveryInput,
  reopened: LogDeliveryInput,
): LogDeliveryInput {
  return {
    ...reapplyFields(opened, current, reopened),
    fields: reapplyNames(opened.fields, current.fields, reopened.fields),
  };
}

export function describeLogDelivery(values: LogDeliveryInput): FieldTexts {
  return {
    'Field selection': values.fields.join(', '),
    'Field delimiter': hasDelimiter(values.outputFormat)
      ? delimiterLabelOf(values.fieldDelimiter)
      : '',
    Partitioning: values.suffixPath,
    'Hive-compatible file format': values.isHiveCompatible ? 'On' : 'Off',
  };
}
