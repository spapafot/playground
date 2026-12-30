import { isDeepStrictEqual } from 'node:util';
import type {
  ProcessingConfiguration,
  Processor,
  ProcessorParameter,
  ProcessorParameterName,
  ProcessorType,
} from '@aws-sdk/client-firehose';

export interface LambdaProcessorDto {
  functionArn: string;
  /** Null when the stream leaves it to Firehose. */
  bufferSizeMb: number | null;
  bufferIntervalSeconds: number | null;
}

/** The part of the processing on the page "Transform and convert records". */
export interface TransformationDto {
  lambda: LambdaProcessorDto | null;
  decompressesLogs: boolean;
  /** Only the content of the message fields. Works with the decompression only. */
  extractsMessages: boolean;
}

export type DeaggregationDto = { type: 'JSON' } | { type: 'DELIMITED'; delimiter: string };

/** The part of the processing that belongs to the destination settings. */
export interface RecordFormatDto {
  newLineDelimiter: boolean;
  deaggregation: DeaggregationDto | null;
  /** The jq expression that makes the partition keys, for example "{team:.team}". */
  partitionQuery: string | null;
}

type Parameters = Partial<Record<ProcessorParameterName, string>>;

/** As the SDK sends it: Firehose takes the two characters for a new line. */
const NEW_LINE = '\\n';
const JSON_PARSING_ENGINE = 'JQ-1.6';
const LOG_COMPRESSION = 'GZIP';
/** Firehose works on a record in this order. */
const PROCESSOR_ORDER: readonly ProcessorType[] = [
  'Decompression',
  'CloudWatchLogProcessing',
  'RecordDeAggregation',
  'Lambda',
  'MetadataExtraction',
  'AppendDelimiterToRecord',
];

/** Goes with the first one, whatever it is set to: alone it makes Firehose refuse every record. */
const DEPENDENT_PROCESSOR: Partial<Record<ProcessorType, ProcessorType>> = {
  Decompression: 'CloudWatchLogProcessing',
};

/** A configuration that is off can still have its processors. */
export function activeProcessors(processing: ProcessingConfiguration | undefined): Processor[] {
  return processing?.Enabled ? (processing.Processors ?? []) : [];
}

function parametersOf(processors: Processor[], type: ProcessorType): Parameters | null {
  const processor = processors.find((candidate) => candidate.Type === type);
  if (!processor) return null;
  return Object.fromEntries(
    (processor.Parameters ?? []).map((parameter) => [
      parameter.ParameterName,
      parameter.ParameterValue,
    ]),
  );
}

const toNumber = (text: string | undefined) => (text === undefined ? null : Number(text));

export function readTransformation(processors: Processor[]): TransformationDto {
  const lambda = parametersOf(processors, 'Lambda');
  return {
    lambda: lambda && {
      functionArn: lambda.LambdaArn ?? '',
      bufferSizeMb: toNumber(lambda.BufferSizeInMBs),
      bufferIntervalSeconds: toNumber(lambda.BufferIntervalInSeconds),
    },
    decompressesLogs: parametersOf(processors, 'Decompression') !== null,
    extractsMessages:
      parametersOf(processors, 'CloudWatchLogProcessing')?.DataMessageExtraction === 'true',
  };
}

function readDeaggregation(processors: Processor[]): DeaggregationDto | null {
  const parameters = parametersOf(processors, 'RecordDeAggregation');
  if (!parameters) return null;
  if (parameters.SubRecordType !== 'DELIMITED') return { type: 'JSON' };
  const delimiter = Buffer.from(parameters.Delimiter ?? '', 'base64').toString('utf8');
  return { type: 'DELIMITED', delimiter };
}

export function readRecordFormat(processors: Processor[]): RecordFormatDto {
  return {
    newLineDelimiter: parametersOf(processors, 'AppendDelimiterToRecord') !== null,
    deaggregation: readDeaggregation(processors),
    partitionQuery: parametersOf(processors, 'MetadataExtraction')?.MetadataExtractionQuery ?? null,
  };
}

/** The parameters that a form sets for each processor, or null when the form has it turned off. */
type ProcessorSettings = Partial<Record<ProcessorType, Parameters | null>>;

export function toTransformationProcessors(transformation: TransformationDto): ProcessorSettings {
  const { lambda, decompressesLogs, extractsMessages } = transformation;
  return {
    Lambda: lambda && {
      LambdaArn: lambda.functionArn,
      BufferSizeInMBs: lambda.bufferSizeMb?.toString(),
      BufferIntervalInSeconds: lambda.bufferIntervalSeconds?.toString(),
    },
    Decompression: decompressesLogs ? { CompressionFormat: LOG_COMPRESSION } : null,
    CloudWatchLogProcessing:
      decompressesLogs && extractsMessages ? { DataMessageExtraction: 'true' } : null,
  };
}

function deaggregationParameters(deaggregation: DeaggregationDto): Parameters {
  if (deaggregation.type === 'JSON') return { SubRecordType: 'JSON' };
  const delimiter = Buffer.from(deaggregation.delimiter, 'utf8').toString('base64');
  return { SubRecordType: 'DELIMITED', Delimiter: delimiter };
}

export function toRecordFormatProcessors(format: RecordFormatDto): ProcessorSettings {
  return {
    AppendDelimiterToRecord: format.newLineDelimiter ? { Delimiter: NEW_LINE } : null,
    RecordDeAggregation: format.deaggregation && deaggregationParameters(format.deaggregation),
    MetadataExtraction:
      format.partitionQuery === null
        ? null
        : {
            MetadataExtractionQuery: format.partitionQuery,
            JsonParsingEngine: JSON_PARSING_ENGINE,
          },
  };
}

function toParameterList(parameters: Parameters): ProcessorParameter[] {
  return Object.entries(parameters).flatMap(([name, value]) =>
    value === undefined
      ? []
      : [{ ParameterName: name as ProcessorParameterName, ParameterValue: value }],
  );
}

/** Before the first one that Firehose runs later. */
function insertProcessor(processors: Processor[], added: Processor): Processor[] {
  const rankOf = ({ Type: type }: Processor) => PROCESSOR_ORDER.findIndex((name) => name === type);
  const index = processors.findIndex((processor) => rankOf(processor) > rankOf(added));
  return processors.toSpliced(index === -1 ? processors.length : index, 0, added);
}

function changeParameters(stored: Processor, before: Parameters, after: Parameters): Processor {
  const names = Object.keys({ ...before, ...after }) as ProcessorParameterName[];
  const parameters = new Map(
    (stored.Parameters ?? []).map((parameter) => [parameter.ParameterName, parameter]),
  );
  for (const name of names.filter((candidate) => before[candidate] !== after[candidate])) {
    const value = after[name];
    if (value === undefined) parameters.delete(name);
    else parameters.set(name, { ParameterName: name, ParameterValue: value });
  }
  return { ...stored, Parameters: [...parameters.values()] };
}

/**
 * Firehose replaces the processors as a whole. Only what differs between `before` and `after`, the
 * settings of a form as stored and as edited, is changed in the current ones. All others stay as
 * they are, also when a form can't show them right, such as a second delimiter or the retries of a
 * Lambda function.
 */
export function changeProcessing(
  current: Processor[],
  before: ProcessorSettings,
  after: ProcessorSettings,
): ProcessingConfiguration {
  const changed = PROCESSOR_ORDER.reduce((processors, type) => {
    const [opened, edited] = [before[type] ?? null, after[type] ?? null];
    if (isDeepStrictEqual(opened, edited)) return processors;
    if (edited === null) {
      const removed = [type, DEPENDENT_PROCESSOR[type]];
      return processors.filter((processor) => !removed.includes(processor.Type));
    }
    const stored = processors.find((processor) => processor.Type === type);
    if (!stored) {
      return insertProcessor(processors, { Type: type, Parameters: toParameterList(edited) });
    }
    const replacement = changeParameters(stored, opened ?? {}, edited);
    return processors.map((processor) => (processor === stored ? replacement : processor));
  }, current);
  return { Enabled: changed.length > 0, Processors: changed };
}

/** The role that invokes the Lambda function. */
export function readFunctionRole(processors: Processor[]): string | null {
  return parametersOf(processors, 'Lambda')?.RoleArn ?? null;
}

/** The same processing with another role for the Lambda function, if a role is given there. */
export function withFunctionRole(
  current: Processor[],
  roleArn: string,
): ProcessingConfiguration | undefined {
  if (readFunctionRole(current) === null) return undefined;
  return changeProcessing(current, { Lambda: {} }, { Lambda: { RoleArn: roleArn } });
}
