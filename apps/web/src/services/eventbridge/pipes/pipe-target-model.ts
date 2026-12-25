import { errorsOfChanges, type FieldTexts } from '../../../utils/edited-form';
import { isFifoQueueName } from '../eventbridge-format';
import type { TargetKind } from '../eventbridge-types';
import { arnError } from '../targets/arn-error';
import type { PipeDetail, PipeInput } from './pipe-types';

/** The targets the emulator delivers to. */
export const PIPE_TARGET_KINDS = [
  'sqs',
  'sns',
  'lambda',
  'states',
  'events',
  'kinesis',
] as const satisfies readonly TargetKind[];

export const PIPE_ENRICHMENT_KINDS = ['lambda', 'states'] as const satisfies readonly TargetKind[];

/** The most records that one call to the service takes; the batch of the source must fit. */
const MAX_TARGET_BATCH_SIZES: Partial<Record<TargetKind, number>> = {
  sqs: 10,
  events: 10,
  kinesis: 500,
};

export interface PipeEnrichmentDraft {
  /** Null for a pipe without an enrichment. */
  kind: TargetKind | null;
  arn: string;
  inputTemplate: string;
}

export interface PipeTargetDraft {
  kind: TargetKind | null;
  arn: string;
  inputTemplate: string;
  waitsForResponse: boolean;
  messageGroupId: string;
  messageDeduplicationId: string;
  partitionKey: string;
  eventSource: string;
  eventDetailType: string;
}

export type PipeEnrichmentErrors = Partial<Record<keyof PipeEnrichmentDraft, string>>;
export type PipeTargetErrors = Partial<Record<keyof PipeTargetDraft, string>>;

export const EMPTY_PIPE_ENRICHMENT: PipeEnrichmentDraft = {
  kind: null,
  arn: '',
  inputTemplate: '',
};

export const EMPTY_PIPE_TARGET: PipeTargetDraft = {
  kind: null,
  arn: '',
  inputTemplate: '',
  waitsForResponse: false,
  messageGroupId: '',
  messageDeduplicationId: '',
  partitionKey: '',
  eventSource: '',
  eventDetailType: '',
};

/** Enrichments are Lambda functions or state machines; any other service is shown as it is. */
export function enrichmentKind(arn: string): TargetKind {
  const service = arn.split(':')[2];
  return service === 'lambda' || service === 'states' ? service : 'other';
}

export function pipeEnrichmentToDraft(pipe: PipeDetail): PipeEnrichmentDraft {
  if (!pipe.enrichmentArn) return EMPTY_PIPE_ENRICHMENT;
  return {
    kind: enrichmentKind(pipe.enrichmentArn),
    arn: pipe.enrichmentArn,
    inputTemplate: pipe.enrichmentInputTemplate ?? '',
  };
}

export function pipeTargetToDraft({ target, targetArn, targetKind }: PipeDetail): PipeTargetDraft {
  return {
    kind: targetKind,
    arn: targetArn,
    inputTemplate: target.inputTemplate ?? '',
    waitsForResponse: target.waitsForResponse,
    messageGroupId: target.sqsMessageGroupId ?? '',
    messageDeduplicationId: target.sqsMessageDeduplicationId ?? '',
    partitionKey: target.kinesisPartitionKey ?? '',
    eventSource: target.event.source ?? '',
    eventDetailType: target.event.detailType ?? '',
  };
}

export function isFifoTarget({ kind, arn }: PipeTargetDraft): boolean {
  return kind === 'sqs' && isFifoQueueName(arn.trim());
}

export function validatePipeEnrichment(draft: PipeEnrichmentDraft): PipeEnrichmentErrors {
  if (!draft.kind) return {};
  const error = arnError(draft.arn, 'Choose or enter an enrichment.');
  return error ? { arn: error } : {};
}

export function validatePipeTarget(
  draft: PipeTargetDraft,
  sourceBatchSize: string,
): PipeTargetErrors {
  if (!draft.kind) return { kind: 'Choose a target.' };
  const errors: PipeTargetErrors = {};
  const maxBatchSize = MAX_TARGET_BATCH_SIZES[draft.kind];
  if (maxBatchSize && Number(sourceBatchSize) > maxBatchSize) {
    errors.kind = `This target takes batches of up to ${maxBatchSize}. Lower the batch size of the source.`;
  }
  const targetArnError = arnError(draft.arn, 'Choose or enter a target.');
  if (targetArnError) errors.arn = targetArnError;
  if (draft.kind === 'sns' && isFifoQueueName(draft.arn.trim())) {
    errors.arn = 'A pipe can send to standard topics only.';
  }
  if (isFifoTarget(draft) && !draft.messageGroupId.trim()) {
    errors.messageGroupId = 'Message group ID is required for FIFO queues.';
  }
  if (draft.kind === 'kinesis' && !draft.partitionKey.trim()) {
    errors.partitionKey = 'Enter a partition key.';
  }
  return errors;
}

const TARGET_ERROR_SOURCES = {
  arn: ['kind', 'arn'],
  messageGroupId: ['kind', 'arn', 'messageGroupId'],
  partitionKey: ['kind', 'arn', 'partitionKey'],
} as const;

/** Without the errors of what the pipe was `opened` with. */
export function validatePipeTargetChanges(
  draft: PipeTargetDraft,
  opened: PipeTargetDraft | undefined,
  sourceBatchSize: string,
): PipeTargetErrors {
  const errors = validatePipeTarget(draft, sourceBatchSize);
  return errorsOfChanges(errors, draft, opened, TARGET_ERROR_SOURCES);
}

export function describePipePath(
  enrichment: PipeEnrichmentDraft,
  target: PipeTargetDraft,
): FieldTexts {
  const isCalled = target.kind === 'lambda' || target.kind === 'states';
  return {
    'Enrichment ARN': enrichment.arn,
    'Input template of the enrichment': enrichment.inputTemplate,
    'Target ARN': target.arn,
    'Input template of the target': target.inputTemplate,
    'Invocation type': !isCalled
      ? ''
      : target.waitsForResponse
        ? 'Synchronously (REQUEST_RESPONSE)'
        : 'Asynchronously (FIRE_AND_FORGET)',
    'Message group ID': target.messageGroupId,
    'Message deduplication ID': target.messageDeduplicationId,
    'Partition key': target.partitionKey,
    'Detail type': target.eventDetailType,
    Source: target.eventSource,
  };
}

/** The enrichment of a stored pipe, in the shape that a save takes. */
export function storedPipeEnrichment(pipe: PipeDetail): PipeInput['enrichment'] {
  if (!pipe.enrichmentArn) return undefined;
  return {
    arn: pipe.enrichmentArn,
    inputTemplate: pipe.enrichmentInputTemplate ?? undefined,
  };
}

/** The target of a stored pipe, in the shape that a save takes. */
export function storedPipeTarget({ target, targetArn }: PipeDetail): PipeInput['target'] {
  const { source, detailType } = target.event;
  return {
    arn: targetArn,
    inputTemplate: target.inputTemplate ?? undefined,
    waitsForResponse: target.waitsForResponse,
    sqsMessageGroupId: target.sqsMessageGroupId ?? undefined,
    sqsMessageDeduplicationId: target.sqsMessageDeduplicationId ?? undefined,
    kinesisPartitionKey: target.kinesisPartitionKey ?? undefined,
    event:
      source || detailType
        ? { source: source ?? undefined, detailType: detailType ?? undefined }
        : undefined,
  };
}

export function buildPipeEnrichment(draft: PipeEnrichmentDraft): PipeInput['enrichment'] {
  if (!draft.kind) return undefined;
  return {
    arn: draft.arn.trim(),
    ...(draft.inputTemplate.trim() ? { inputTemplate: draft.inputTemplate } : {}),
  };
}

export function buildPipeTarget(draft: PipeTargetDraft): PipeInput['target'] {
  const { kind } = draft;
  const optional = <Key extends string>(key: Key, text: string) =>
    (text.trim() ? { [key]: text.trim() } : {}) as Partial<Record<Key, string>>;
  return {
    arn: draft.arn.trim(),
    ...(draft.inputTemplate.trim() ? { inputTemplate: draft.inputTemplate } : {}),
    ...(kind === 'lambda' || kind === 'states' ? { waitsForResponse: draft.waitsForResponse } : {}),
    ...(isFifoTarget(draft)
      ? {
          ...optional('sqsMessageGroupId', draft.messageGroupId),
          ...optional('sqsMessageDeduplicationId', draft.messageDeduplicationId),
        }
      : {}),
    ...(kind === 'kinesis' ? optional('kinesisPartitionKey', draft.partitionKey) : {}),
    ...(kind === 'events'
      ? {
          event: {
            ...optional('source', draft.eventSource),
            ...optional('detailType', draft.eventDetailType),
          },
        }
      : {}),
  };
}
