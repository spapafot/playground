import { errorsOfChanges, type FieldTexts, keepStored } from '../../../utils/edited-form';
import { formatSeconds } from '../firehose-format';
import type { Transformation } from '../firehose-types';
import { findNumberError, type NumberRange } from './number-range';

const FUNCTION_ARN_PATTERN = /^arn:[^:]+:lambda:[^:]+:\d{12}:function:[\w-]+(?::[\w$-]+)?$/;
export const LAMBDA_BUFFER_RANGE: NumberRange = { min: 0.2, max: 3 };
export const LAMBDA_INTERVAL_RANGE: NumberRange = { min: 0, max: 900 };
const DECIMAL_PATTERN = /^\d+(?:\.\d+)?$/;

export interface TransformationValues {
  usesLambda: boolean;
  functionArn: string;
  bufferSizeMb: string;
  bufferIntervalSeconds: string;
  decompressesLogs: boolean;
  extractsMessages: boolean;
}

export type TransformationErrors = Partial<
  Record<'functionArn' | 'bufferSizeMb' | 'bufferIntervalSeconds', string>
>;

export const NEW_TRANSFORMATION: Readonly<TransformationValues> = {
  usesLambda: false,
  functionArn: '',
  bufferSizeMb: '1',
  bufferIntervalSeconds: '60',
  decompressesLogs: false,
  extractsMessages: false,
};

export function toTransformationValues({
  lambda,
  decompressesLogs,
  extractsMessages,
}: Transformation): TransformationValues {
  return {
    usesLambda: lambda !== null,
    functionArn: lambda?.functionArn ?? '',
    bufferSizeMb: lambda?.bufferSizeMb?.toString() ?? NEW_TRANSFORMATION.bufferSizeMb,
    bufferIntervalSeconds:
      lambda?.bufferIntervalSeconds?.toString() ?? NEW_TRANSFORMATION.bufferIntervalSeconds,
    decompressesLogs,
    extractsMessages,
  };
}

/** Call it only for values without an error. */
export function toTransformation(values: TransformationValues): Transformation {
  return {
    lambda: values.usesLambda
      ? {
          functionArn: values.functionArn.trim(),
          bufferSizeMb: Number(values.bufferSizeMb),
          bufferIntervalSeconds: Number(values.bufferIntervalSeconds),
        }
      : null,
    decompressesLogs: values.decompressesLogs,
    extractsMessages: values.decompressesLogs && values.extractsMessages,
  };
}

/** The settings to save: what the user left alone stays as it is stored. */
export function toEditedTransformation(
  stored: Transformation,
  opened: TransformationValues,
  values: TransformationValues,
): Transformation {
  return keepStored(stored, toTransformation(opened), toTransformation(values));
}

function findBufferSizeError(text: string): string | undefined {
  const size = DECIMAL_PATTERN.test(text.trim()) ? Number(text) : NaN;
  const { min, max } = LAMBDA_BUFFER_RANGE;
  return size >= min && size <= max ? undefined : `Enter a number from ${min} to ${max}.`;
}

/** `opened` for an edit: a stored value that the user left alone is no error. */
export function findTransformationErrors(
  values: TransformationValues,
  opened?: TransformationValues,
): TransformationErrors {
  if (!values.usesLambda) return {};
  const errors: TransformationErrors = {
    functionArn: FUNCTION_ARN_PATTERN.test(values.functionArn.trim())
      ? undefined
      : 'Choose a function or enter its ARN.',
    bufferSizeMb: findBufferSizeError(values.bufferSizeMb),
    bufferIntervalSeconds: findNumberError(values.bufferIntervalSeconds, LAMBDA_INTERVAL_RANGE),
  };
  return errorsOfChanges(errors, values, opened, { functionArn: ['functionArn', 'usesLambda'] });
}

const onOff = (isOn: boolean) => (isOn ? 'On' : 'Off');

export function describeTransformation(values: TransformationValues): FieldTexts {
  return {
    'Transform source records with AWS Lambda': onOff(values.usesLambda),
    ...(values.usesLambda && {
      'AWS Lambda function': values.functionArn,
      'Buffer size': `${values.bufferSizeMb} MB`,
      'Buffer interval': formatSeconds(values.bufferIntervalSeconds),
    }),
    'Decompress source records from Amazon CloudWatch Logs': onOff(values.decompressesLogs),
    'Extract message fields only from log events': onOff(values.extractsMessages),
  };
}
