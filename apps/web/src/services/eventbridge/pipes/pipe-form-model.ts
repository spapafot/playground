import {
  type ServiceRoleChoice,
  serviceRoleError,
  suggestRoleName,
} from '../../../components/service-role';
import { type FieldTexts, keepStored, reapplyFields } from '../../../utils/edited-form';
import { fromTagMap, type TagDraft } from '../../../utils/tags';
import {
  chosenLogGroupName,
  LOG_LEVEL_LABELS,
  type LoggingDraft,
  logGroupNameError,
  NO_LOGGING,
  toLoggingDraft,
} from '../components/logging-draft';
import { hasTagErrors, validateEventBridgeTags } from '../eventbridge-tags';
import { formatRoleChoice } from '../service-roles/format-role-choice';
import type { RoleUsage } from '../service-roles/resolve-role';
import { singleLineDescriptionError } from '../single-line-description';
import { keepStoredTarget } from '../targets/keep-stored-target';
import {
  buildPipeSource,
  describePipeSource,
  EMPTY_PIPE_SOURCE,
  type PipeSourceDraft,
  pipeSourceToDraft,
  reapplySourceEdits,
  storedPipeSource,
  validatePipeSource,
} from './pipe-source-model';
import {
  buildPipeEnrichment,
  buildPipeTarget,
  describePipePath,
  EMPTY_PIPE_ENRICHMENT,
  EMPTY_PIPE_TARGET,
  type PipeEnrichmentDraft,
  pipeEnrichmentToDraft,
  type PipeTargetDraft,
  pipeTargetToDraft,
  storedPipeEnrichment,
  storedPipeTarget,
  validatePipeEnrichment,
  validatePipeTargetChanges,
} from './pipe-target-model';
import type { PipeDetail, PipeEdit, PipeInput } from './pipe-types';
import { customKeyError } from '../components/custom-key';

const NAME_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;
const DEFAULT_LOG_GROUP_PREFIX = '/aws/vendedlogs/pipes/';
export const PIPE_ROLE_NAME_PREFIX = 'Amazon_EventBridge_Pipe';
export const PIPE_NAME_CONSTRAINT =
  'Up to 64 letters, numbers, periods (.), hyphens (-) and underscores (_).';
export const MAX_PIPE_FILTERS = 5;

export const PIPE_STEP = {
  source: 0,
  filtering: 1,
  enrichment: 2,
  target: 3,
  settings: 4,
  review: 5,
} as const;

export interface PipeFormValues {
  name: string;
  description: string;
  source: PipeSourceDraft;
  filters: string[];
  enrichment: PipeEnrichmentDraft;
  target: PipeTargetDraft;
  startsImmediately: boolean;
  logging: LoggingDraft;
  /** Whether "Customize encryption settings" is ticked. */
  usesCustomKey: boolean;
  kmsKeyArn: string;
  role: ServiceRoleChoice;
  tags: TagDraft[];
}

export interface PipeNameErrors {
  name?: string;
  description?: string;
}

export interface PipeSettingsErrors {
  role: string | null;
  kmsKey?: string;
  logGroupName?: string;
  tags: Array<string | null>;
}

export function createPipeFormValues(
  source?: Pick<PipeSourceDraft, 'kind' | 'arn'>,
): PipeFormValues {
  return {
    name: '',
    description: '',
    source: { ...EMPTY_PIPE_SOURCE, ...source },
    filters: [],
    enrichment: EMPTY_PIPE_ENRICHMENT,
    target: EMPTY_PIPE_TARGET,
    startsImmediately: true,
    logging: NO_LOGGING,
    usesCustomKey: false,
    kmsKeyArn: '',
    role: { mode: 'new', roleName: suggestRoleName(PIPE_ROLE_NAME_PREFIX) },
    tags: [],
  };
}

/** Prefills the form from an existing pipe for Edit pipe. */
export function pipeToFormValues(pipe: PipeDetail): PipeFormValues {
  return {
    name: pipe.name,
    description: pipe.description ?? '',
    source: pipeSourceToDraft(pipe),
    filters: pipe.filters,
    enrichment: pipeEnrichmentToDraft(pipe),
    target: pipeTargetToDraft(pipe),
    startsImmediately: pipe.state !== 'STOPPED',
    logging: toLoggingDraft(pipe.logging, pipe.logging?.includesExecutionData ?? false),
    usesCustomKey: Boolean(pipe.kmsKeyArn),
    kmsKeyArn: pipe.kmsKeyArn ?? '',
    role: { mode: 'existing', roleArn: pipe.roleArn },
    tags: fromTagMap(pipe.tags),
  };
}

/** The user's changes, put into the pipe as somebody else saved it meanwhile. */
export function reapplyPipeEdits(
  opened: PipeFormValues,
  current: PipeFormValues,
  reopened: PipeFormValues,
): PipeFormValues {
  return {
    ...reapplyFields(opened, current, reopened, [
      // The target gets what the enrichment answers, and the role may call only the two
      ['enrichment', 'target', 'role'],
      ['usesCustomKey', 'kmsKeyArn'],
    ]),
    source: reapplySourceEdits(opened.source, current.source, reopened.source),
  };
}

/** What the fields say, to name the stored values that a save replaces. */
export function describePipe(values: PipeFormValues): FieldTexts {
  const { level, includesData } = values.logging;
  return {
    Description: values.description,
    ...describePipeSource(values.source),
    'Event patterns': values.filters.join(', '),
    ...describePipePath(values.enrichment, values.target),
    'Execution role': formatRoleChoice(values.role),
    'AWS KMS key': values.kmsKeyArn || 'AWS owned key',
    'Log level': LOG_LEVEL_LABELS[level],
    'Execution data in the log': includesData ? 'Included' : '',
    'CloudWatch log group': (level !== 'OFF' && pipeLogGroupName(values)) || '',
  };
}

export function suggestedPipeLogGroup({ name }: PipeFormValues): string {
  return `${DEFAULT_LOG_GROUP_PREFIX}${name.trim()}`;
}

/** Undefined when the records keep going to a bucket or a delivery stream. */
export function pipeLogGroupName(values: PipeFormValues): string | undefined {
  return chosenLogGroupName(values.logging, suggestedPipeLogGroup(values));
}

export function validatePipeName({ name, description }: PipeFormValues): PipeNameErrors {
  const errors: PipeNameErrors = {};
  if (!NAME_PATTERN.test(name.trim())) errors.name = `Enter a pipe name. ${PIPE_NAME_CONSTRAINT}`;
  const descriptionError = singleLineDescriptionError(description);
  if (descriptionError) errors.description = descriptionError;
  return errors;
}

/** One entry per filter: its error, or null. */
export function validatePipeFilters(filters: string[]): Array<string | null> {
  return filters.map((filter) => {
    if (!filter.trim()) return 'Enter an event pattern, or remove the filter.';
    try {
      const pattern: unknown = JSON.parse(filter);
      const isObject = typeof pattern === 'object' && pattern !== null && !Array.isArray(pattern);
      return isObject ? null : 'The event pattern must be a JSON object.';
    } catch (error) {
      return `Invalid JSON: ${error instanceof Error ? error.message : String(error)}`;
    }
  });
}

export function validatePipeSettings(values: PipeFormValues): PipeSettingsErrors {
  return {
    role: serviceRoleError(values.role),
    kmsKey: customKeyError(values.usesCustomKey, values.kmsKeyArn),
    tags: validateEventBridgeTags(values.tags),
    logGroupName: logGroupNameError(values.logging, suggestedPipeLogGroup(values)),
  };
}

/** What a pipe holds since it was `opened` always passes. */
export function isPipeStepValid(
  stepIndex: number,
  values: PipeFormValues,
  opened?: PipeFormValues,
): boolean {
  const hasNoErrors = (errors: object) => Object.keys(errors).length === 0;
  switch (stepIndex) {
    case PIPE_STEP.source:
      return (
        hasNoErrors(validatePipeName(values)) && hasNoErrors(validatePipeSource(values.source))
      );
    case PIPE_STEP.filtering:
      return validatePipeFilters(values.filters).every((error) => error === null);
    case PIPE_STEP.enrichment:
      return hasNoErrors(validatePipeEnrichment(values.enrichment));
    case PIPE_STEP.target:
      return hasNoErrors(
        validatePipeTargetChanges(values.target, opened?.target, values.source.batchSize),
      );
    case PIPE_STEP.settings: {
      const { role, kmsKey, logGroupName, tags } = validatePipeSettings(values);
      return (
        role === null && kmsKey === undefined && logGroupName === undefined && !hasTagErrors(tags)
      );
    }
    default:
      return true;
  }
}

/** Call it only with values that have no errors. */
export function buildPipeInput(values: PipeFormValues, roleArn: string): PipeInput {
  const description = values.description.trim();
  const enrichment = buildPipeEnrichment(values.enrichment);
  const kmsKeyArn = values.kmsKeyArn.trim();
  const { level, includesData } = values.logging;
  return {
    ...(description ? { description } : {}),
    source: buildPipeSource(values.source),
    filters: values.filters,
    ...(enrichment ? { enrichment } : {}),
    target: buildPipeTarget(values.target),
    roleArn,
    ...(level === 'OFF'
      ? {}
      : {
          logging: {
            level,
            includesExecutionData: includesData,
            logGroupName: pipeLogGroupName(values),
          },
        }),
    ...(kmsKeyArn ? { kmsKeyArn } : {}),
  };
}

/** The settings of a stored pipe, in the shape that a save takes. */
function storedPipeInput(pipe: PipeDetail): PipeInput {
  const { logging } = pipe;
  return {
    description: pipe.description ?? undefined,
    source: storedPipeSource(pipe),
    filters: pipe.filters,
    enrichment: storedPipeEnrichment(pipe),
    target: storedPipeTarget(pipe),
    roleArn: pipe.roleArn,
    logging: logging ? { ...logging, logGroupName: logging.logGroupName ?? undefined } : undefined,
    kmsKeyArn: pipe.kmsKeyArn ?? undefined,
  };
}

/** The edit that `input` makes. `opened` are the values that `pipe` filled the form with. */
export function buildPipeEdit(
  input: PipeInput,
  opened: PipeFormValues,
  pipe: PipeDetail,
): PipeEdit {
  const loaded = storedPipeInput(pipe);
  const openedInput = buildPipeInput(opened, pipe.roleArn);
  const { enrichment } = input;
  return {
    input: {
      ...keepStored(loaded, openedInput, input),
      enrichment:
        enrichment && keepStoredTarget(loaded.enrichment, openedInput.enrichment, enrichment),
      target: keepStoredTarget(loaded.target, openedInput.target, input.target),
    },
    loaded,
  };
}

/** What a new role must reach: everything the pipe reads, calls, sends to and writes. */
export function pipeRoleUsage(sourceArn: string, input: PipeInput): RoleUsage {
  const [, , , region = '', accountId = ''] = sourceArn.split(':');
  const deadLetterQueueArn = input.source.stream?.deadLetterQueueArn;
  const logGroupName = input.logging?.logGroupName;
  return {
    sourceArns: [sourceArn],
    targetArns: [
      input.target.arn,
      ...(input.enrichment ? [input.enrichment.arn] : []),
      ...(deadLetterQueueArn ? [deadLetterQueueArn] : []),
    ],
    logGroupArns: logGroupName
      ? [`arn:aws:logs:${region}:${accountId}:log-group:${logGroupName}`]
      : [],
    kmsKeyArns: input.kmsKeyArn ? [input.kmsKeyArn] : [],
  };
}
