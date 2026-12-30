import { errorsOfChanges, type FieldTexts } from '../../../utils/edited-form';
import { getJsonErrorText } from '../../../utils/json';
import { isFifoQueueName } from '../eventbridge-format';
import type { TargetKind } from '../eventbridge-types';
import { arnError } from '../targets/arn-error';
import {
  buildEcsTask,
  describeEcsTask,
  type EcsTaskDraft,
  type EcsTaskErrors,
  ecsTaskToDraft,
  EMPTY_ECS_TASK,
  validateEcsTask,
} from '../targets/ecs-task-model';
import type { ScheduleTarget, ScheduleTargetInput } from './scheduler-types';

const UNIVERSAL_TARGET_PREFIX = 'arn:aws:scheduler:::aws-sdk:';
const API_PART_PATTERN = /^[A-Za-z0-9-]+$/;
const RESERVED_SOURCE_PREFIX = 'aws.';

/**
 * The kinds the form offers, in the order of the console's tiles. The emulator takes a Firehose
 * stream too, but never sends anything to it.
 */
export const SCHEDULE_TARGET_KINDS = [
  'lambda',
  'sqs',
  'sns',
  'states',
  'events',
  'kinesis',
  'ecs',
  'aws-sdk',
] as const satisfies readonly TargetKind[];

export interface ScheduleTargetDraft {
  kind: TargetKind | null;
  arn: string;
  /** The service and operation of an AWS API target, for example "sqs" and "sendMessage". */
  apiService: string;
  apiOperation: string;
  input: string;
  messageGroupId: string;
  partitionKey: string;
  eventSource: string;
  eventDetailType: string;
  ecsTask: EcsTaskDraft;
}

export interface ScheduleTargetErrors {
  kind?: string;
  arn?: string;
  apiService?: string;
  apiOperation?: string;
  input?: string;
  messageGroupId?: string;
  partitionKey?: string;
  eventSource?: string;
  eventDetailType?: string;
  ecsTask?: EcsTaskErrors;
}

export const EMPTY_SCHEDULE_TARGET: ScheduleTargetDraft = {
  kind: null,
  arn: '',
  apiService: '',
  apiOperation: '',
  input: '',
  messageGroupId: '',
  partitionKey: '',
  eventSource: '',
  eventDetailType: '',
  ecsTask: EMPTY_ECS_TASK,
};

/** The kinds whose input the target reads as JSON. The others take any text. */
export function takesJsonInput(kind: TargetKind | null): boolean {
  return kind === 'lambda' || kind === 'states' || kind === 'events' || kind === 'aws-sdk';
}

export function isFifoTarget(draft: ScheduleTargetDraft): boolean {
  return draft.kind === 'sqs' && isFifoQueueName(draft.arn.trim());
}

/** The ARN the schedule stores; an AWS API target has one made of its service and operation. */
export function scheduleTargetArn(draft: ScheduleTargetDraft): string {
  return draft.kind === 'aws-sdk'
    ? `${UNIVERSAL_TARGET_PREFIX}${draft.apiService.trim()}:${draft.apiOperation.trim()}`
    : draft.arn.trim();
}

export function scheduleTargetToDraft(target: ScheduleTarget): ScheduleTargetDraft {
  const [apiService = '', apiOperation = ''] =
    target.kind === 'aws-sdk' ? target.arn.slice(UNIVERSAL_TARGET_PREFIX.length).split(':') : [];
  return {
    kind: target.kind,
    arn: target.arn,
    apiService,
    apiOperation,
    input: target.input ?? '',
    messageGroupId: target.sqsMessageGroupId ?? '',
    partitionKey: target.kinesisPartitionKey ?? '',
    eventSource: target.event?.source ?? '',
    eventDetailType: target.event?.detailType ?? '',
    ecsTask: ecsTaskToDraft(target.ecsTask),
  };
}

function validateEvent(draft: ScheduleTargetDraft): ScheduleTargetErrors {
  const errors: ScheduleTargetErrors = {};
  const source = draft.eventSource.trim();
  if (!source) errors.eventSource = 'Enter a source.';
  else if (source.startsWith(RESERVED_SOURCE_PREFIX)) {
    errors.eventSource = 'A source can\'t start with "aws.".';
  }
  if (!draft.eventDetailType.trim()) errors.eventDetailType = 'Enter a detail type.';
  if (!draft.input.trim().startsWith('{')) errors.input = 'Enter the event detail as JSON object.';
  return errors;
}

function validateAwsApi(draft: ScheduleTargetDraft): ScheduleTargetErrors {
  const errors: ScheduleTargetErrors = {};
  if (!API_PART_PATTERN.test(draft.apiService.trim())) {
    errors.apiService = 'Enter the name of an AWS service, such as sqs.';
  }
  if (!API_PART_PATTERN.test(draft.apiOperation.trim())) {
    errors.apiOperation = 'Enter an API operation, such as sendMessage.';
  }
  return errors;
}

export function validateScheduleTarget(draft: ScheduleTargetDraft): ScheduleTargetErrors {
  if (!draft.kind) return { kind: 'Choose a target.' };
  if (draft.kind === 'aws-sdk') {
    const inputError = getJsonErrorText(draft.input);
    return { ...validateAwsApi(draft), ...(inputError ? { input: inputError } : {}) };
  }

  const errors: ScheduleTargetErrors = draft.kind === 'events' ? validateEvent(draft) : {};
  const targetArnError = arnError(draft.arn, 'Choose or enter a target.');
  if (targetArnError) errors.arn = targetArnError;
  const inputError = takesJsonInput(draft.kind) ? getJsonErrorText(draft.input) : undefined;
  if (inputError) errors.input = inputError;
  if (isFifoTarget(draft) && !draft.messageGroupId.trim()) {
    errors.messageGroupId = 'Message group ID is required for FIFO queues.';
  }
  if (draft.kind === 'kinesis' && !draft.partitionKey.trim()) {
    errors.partitionKey = 'Enter a partition key.';
  }
  if (draft.kind === 'ecs') {
    const ecsErrors = validateEcsTask(draft.ecsTask);
    if (Object.keys(ecsErrors).length > 0) errors.ecsTask = ecsErrors;
  }
  return errors;
}

const RESOURCE_FIELDS = ['kind', 'arn', 'apiService', 'apiOperation'] as const;
const TARGET_ERROR_SOURCES = {
  arn: RESOURCE_FIELDS,
  apiService: RESOURCE_FIELDS,
  apiOperation: RESOURCE_FIELDS,
  input: [...RESOURCE_FIELDS, 'input'],
  messageGroupId: [...RESOURCE_FIELDS, 'messageGroupId'],
  partitionKey: [...RESOURCE_FIELDS, 'partitionKey'],
  eventSource: [...RESOURCE_FIELDS, 'eventSource'],
  eventDetailType: [...RESOURCE_FIELDS, 'eventDetailType'],
  ecsTask: [...RESOURCE_FIELDS, 'ecsTask'],
} as const;

/** Without the errors of what the schedule was `opened` with. */
export function validateScheduleTargetChanges(
  draft: ScheduleTargetDraft,
  opened: ScheduleTargetDraft | undefined,
): ScheduleTargetErrors {
  return errorsOfChanges(validateScheduleTarget(draft), draft, opened, TARGET_ERROR_SOURCES);
}

export function describeScheduleTarget(draft: ScheduleTargetDraft): FieldTexts {
  return {
    'Target ARN': scheduleTargetArn(draft),
    Input: draft.input,
    'Message group ID': isFifoTarget(draft) ? draft.messageGroupId : '',
    'Partition key': draft.kind === 'kinesis' ? draft.partitionKey : '',
    'Detail type': draft.kind === 'events' ? draft.eventDetailType : '',
    Source: draft.kind === 'events' ? draft.eventSource : '',
    ...(draft.kind === 'ecs' ? describeEcsTask(draft.ecsTask) : {}),
  };
}

/** The target of a stored schedule, in the shape that a save takes. */
export function storedScheduleTarget(target: ScheduleTarget): ScheduleTargetInput {
  return {
    arn: target.arn,
    roleArn: target.roleArn,
    input: target.input ?? undefined,
    sqsMessageGroupId: target.sqsMessageGroupId ?? undefined,
    kinesisPartitionKey: target.kinesisPartitionKey ?? undefined,
    event: target.event ?? undefined,
    ecsTask: target.ecsTask ?? undefined,
    maximumRetryAttempts: target.maximumRetryAttempts,
    maximumEventAgeInSeconds: target.maximumEventAgeInSeconds,
    deadLetterQueueArn: target.deadLetterQueueArn ?? undefined,
  };
}

/** The part of the target that does not depend on the settings step. */
export function buildScheduleTarget(
  draft: ScheduleTargetDraft,
): Pick<
  ScheduleTargetInput,
  'arn' | 'input' | 'sqsMessageGroupId' | 'kinesisPartitionKey' | 'event' | 'ecsTask'
> {
  return {
    arn: scheduleTargetArn(draft),
    ...(draft.input.trim() ? { input: draft.input } : {}),
    ...(isFifoTarget(draft) ? { sqsMessageGroupId: draft.messageGroupId.trim() } : {}),
    ...(draft.kind === 'kinesis' ? { kinesisPartitionKey: draft.partitionKey.trim() } : {}),
    ...(draft.kind === 'events'
      ? { event: { source: draft.eventSource.trim(), detailType: draft.eventDetailType.trim() } }
      : {}),
    ...(draft.kind === 'ecs' ? { ecsTask: buildEcsTask(draft.ecsTask) } : {}),
  };
}
