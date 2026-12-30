import type {
  ProcessingConfiguration,
  Processor,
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

/** The parameters of the processors that a form shows, or null to take a processor out. */
type ProcessorEdit = Partial<Record<ProcessorType, Parameters | null>>;

export function editTransformation(transformation: TransformationDto): ProcessorEdit {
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

export function editRecordFormat(format: RecordFormatDto): ProcessorEdit {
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

function toProcessor(type: ProcessorType, parameters: Parameters): Processor {
  return {
    Type: type,
    Parameters: Object.entries(parameters).flatMap(([name, value]) =>
      value === undefined
        ? []
        : [{ ParameterName: name as ProcessorParameterName, ParameterValue: value }],
    ),
  };
}

/**
 * Firehose replaces the processors as a whole, so the ones that a form doesn't show stay, and so do
 * the parameters that it doesn't show, such as the retries and the role of a Lambda function.
 */
export function editProcessors(current: Processor[], edit: ProcessorEdit): ProcessingConfiguration {
  const processors = PROCESSOR_ORDER.flatMap((type) => {
    const stored = parametersOf(current, type);
    const edited = edit[type];
    if (edited === undefined) return stored ? [toProcessor(type, stored)] : [];
    if (edited === null) return [];
    const kept = type === 'Lambda' ? stored : null;
    return [toProcessor(type, { ...kept, ...edited })];
  });
  return { Enabled: processors.length > 0, Processors: processors };
}

/** The same processing with another role for the Lambda function, if a role is given there. */
export function withLambdaRole(
  current: Processor[],
  roleArn: string,
): ProcessingConfiguration | undefined {
  if (!parametersOf(current, 'Lambda')?.RoleArn) return undefined;
  return editProcessors(current, { Lambda: { RoleArn: roleArn } });
}
