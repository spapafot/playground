import { isDeepStrictEqual } from 'node:util';
import {
  CreateStateMachineCommand,
  DeleteStateMachineCommand,
  DescribeStateMachineCommand,
  type DescribeStateMachineCommandOutput,
  type EncryptionConfiguration,
  ListTagsForResourceCommand,
  type LoggingConfiguration,
  type LogLevel,
  paginateListStateMachines,
  type StateMachineListItem,
  type StateMachineType,
  type Tag,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateStateMachineCommand,
  ValidateStateMachineDefinitionCommand,
} from '@aws-sdk/client-sfn';
import { changedSinceOpenedError } from '../shared/loaded-state.js';
import { saveTags, type TagMap, type TagsChange } from '../shared/save-tags.js';
import { withReportedRollback } from '../shared/reported-rollback.js';
import { deleteLogGroup, ensureLogGroup, logGroupNameOf } from './log-groups.js';
import { callsFunction } from './role-permissions.js';
import { readEach } from '../shared/read-each.js';
import {
  conflictError,
  stateMachineArn,
  type StepFunctionsContext,
  toIso,
  unlessGone,
} from './stepfunctions-common.js';

const PAGE_SIZE = 1000;
const MAX_DIAGNOSTICS = 100;

export interface StateMachineSummaryDto {
  name: string;
  arn: string;
  /** "STANDARD" or "EXPRESS". */
  type: string;
  /** "ACTIVE", or "DELETING" until the last execution of a deleted state machine has ended. */
  status: string;
  /** ISO 8601, as every date here. */
  createdAt: string | null;
}

export interface StateMachinesOfFunctionDto {
  stateMachines: StateMachineSummaryDto[];
  /** Those that could not be checked, because the KMS key of their definition can't be used. */
  unreadableNames: string[];
}

export interface LoggingSettings {
  /** "OFF", "ALL", "ERROR" or "FATAL". */
  level: LogLevel;
  includesExecutionData: boolean;
  /** Can be set while the level is "OFF": Step Functions keeps it. */
  logGroupName: string | null;
}

/** What a user can change in a state machine. */
export interface StateMachineSettings {
  /** The text as the user wrote it, with its layout. */
  definition: string;
  roleArn: string;
  logging: LoggingSettings;
  isTracingEnabled: boolean;
  /** A customer managed key as ARN, ID or alias. Null for the key that AWS owns. */
  kmsKeyId: string | null;
}

export interface StateMachineDetailDto extends StateMachineSummaryDto, StateMachineSettings {
  tags: TagMap;
}

export interface CreateStateMachineInput extends StateMachineSettings {
  name: string;
  type: StateMachineType;
  tags?: TagMap;
  /** Also publishes the first version. */
  publishesVersion: boolean;
}

export interface UpdateStateMachineInput extends Partial<StateMachineSettings> {
  /** The same settings as the form was opened with. */
  loaded?: Partial<StateMachineSettings>;
}

export interface DiagnosticDto {
  /** "ERROR" or "WARNING". */
  severity: string;
  code: string;
  message: string;
  /** A JSON pointer such as "/States/Pay/Next", or null. */
  location: string | null;
  /** The place in the text, only for a text that is no JSON. */
  line: number | null;
  column: number | null;
}

export interface ValidationDto {
  isValid: boolean;
  diagnostics: DiagnosticDto[];
  /** Whether there are more diagnostics than these. */
  isTruncated: boolean;
}

const JSON_POSITION_PATTERN = /line: (\d+), column: (\d+)\]\s*$/;
/** The JSON parser repeats the whole definition before each position that it names. */
const JSON_SOURCE_PATTERN = /\[Source: [\s\S]*?; line: (\d+), column: (\d+)\]/g;
/** The place of the problem, which a diagnostic has as numbers. */
const LAST_POSITION_PATTERN = /\s*at line \d+, column \d+\s*$/;

function readableMessage(message: string): string {
  return message
    .replace(JSON_SOURCE_PATTERN, 'line $1, column $2')
    .replace(LAST_POSITION_PATTERN, '');
}

function toLogging(configuration: LoggingConfiguration | undefined): LoggingSettings {
  const logGroup = configuration?.destinations?.[0]?.cloudWatchLogsLogGroup;
  return {
    level: configuration?.level ?? 'OFF',
    includesExecutionData: configuration?.includeExecutionData ?? false,
    logGroupName: logGroupNameOf(logGroup?.logGroupArn),
  };
}

export function toSettings(stateMachine: DescribeStateMachineCommandOutput): StateMachineSettings {
  return {
    definition: stateMachine.definition ?? '',
    roleArn: stateMachine.roleArn ?? '',
    logging: toLogging(stateMachine.loggingConfiguration),
    isTracingEnabled: stateMachine.tracingConfiguration?.enabled ?? false,
    kmsKeyId: stateMachine.encryptionConfiguration?.kmsKeyId ?? null,
  };
}

function toSummary(
  { name, stateMachineArn: arn, type, creationDate }: StateMachineListItem,
  status: string,
): StateMachineSummaryDto {
  return {
    name: name ?? '',
    arn: arn ?? '',
    type: type ?? 'STANDARD',
    status,
    createdAt: toIso(creationDate),
  };
}

/** An encrypted definition can only be read with its key. */
function isKmsError(error: unknown): boolean {
  return error instanceof Error && error.name.startsWith('Kms');
}

export function toTagMap(tags: Tag[] | undefined): TagMap {
  return Object.fromEntries((tags ?? []).map(({ key, value }) => [key ?? '', value ?? '']));
}

function toTagList(tags: TagMap): Tag[] {
  return Object.entries(tags).map(([key, value]) => ({ key, value }));
}

async function listItems(context: StepFunctionsContext): Promise<StateMachineListItem[]> {
  const items: StateMachineListItem[] = [];
  const pages = paginateListStateMachines({ client: context.sfn(), pageSize: PAGE_SIZE }, {});
  for await (const page of pages) items.push(...(page.stateMachines ?? []));
  return items;
}

export async function countStateMachines(context: StepFunctionsContext): Promise<number> {
  return (await listItems(context)).length;
}

async function listDescribed<Result>(
  context: StepFunctionsContext,
  read: (item: StateMachineListItem) => Promise<Result | null>,
): Promise<Result[]> {
  const described = await readEach(await listItems(context), (item) =>
    unlessGone(() => read(item)),
  );
  return described.filter((result) => result !== null);
}

export async function listStateMachines(
  context: StepFunctionsContext,
): Promise<StateMachineSummaryDto[]> {
  // The list has no status, and a state machine with running executions stays in it after a delete
  return listDescribed(context, async (item) => {
    const { status } = await context.sfn().send(
      new DescribeStateMachineCommand({
        stateMachineArn: item.stateMachineArn,
        includedData: 'METADATA_ONLY',
      }),
    );
    return toSummary(item, status ?? 'ACTIVE');
  });
}

/** The state machines whose definition calls a Lambda function. */
export async function listStateMachinesOfFunction(
  context: StepFunctionsContext,
  functionName: string,
): Promise<StateMachinesOfFunctionDto> {
  const account = { region: context.region, accountId: await context.getAccountId() };
  const unreadableNames: string[] = [];
  const stateMachines = await listDescribed(context, async (item) => {
    try {
      const { definition = '', status } = await context
        .sfn()
        .send(new DescribeStateMachineCommand({ stateMachineArn: item.stateMachineArn }));
      return callsFunction(definition, functionName, account)
        ? toSummary(item, status ?? 'ACTIVE')
        : null;
    } catch (error) {
      // One key that is disabled or deleted must not hide the other state machines
      if (!isKmsError(error)) throw error;
      unreadableNames.push(item.name ?? '');
      return null;
    }
  });
  return { stateMachines, unreadableNames: unreadableNames.sort() };
}

export async function getStateMachine(
  context: StepFunctionsContext,
  name: string,
): Promise<StateMachineDetailDto> {
  const arn = await stateMachineArn(context, name);
  const [stateMachine, { tags }] = await Promise.all([
    context.sfn().send(new DescribeStateMachineCommand({ stateMachineArn: arn })),
    context.sfn().send(new ListTagsForResourceCommand({ resourceArn: arn })),
  ]);
  return {
    ...toSummary(stateMachine, stateMachine.status ?? 'ACTIVE'),
    ...toSettings(stateMachine),
    tags: toTagMap(tags),
  };
}

async function toLoggingConfiguration(
  context: StepFunctionsContext,
  { level, includesExecutionData, logGroupName }: LoggingSettings,
  storedConfiguration?: LoggingConfiguration,
): Promise<LoggingConfiguration> {
  const configuration = { level, includeExecutionData: includesExecutionData };
  if (logGroupName === null) return configuration;
  const storedArn = storedConfiguration?.destinations?.[0]?.cloudWatchLogsLogGroup?.logGroupArn;
  // A log group of another account or Region keeps its ARN while its name stays
  const logGroupArn =
    storedArn && logGroupNameOf(storedArn) === logGroupName
      ? storedArn
      : `arn:aws:logs:${context.region}:${await context.getAccountId()}:log-group:${logGroupName}:*`;
  return { ...configuration, destinations: [{ cloudWatchLogsLogGroup: { logGroupArn } }] };
}

function toEncryptionConfiguration(
  kmsKeyId: string | null,
  stored?: EncryptionConfiguration,
): EncryptionConfiguration {
  if (kmsKeyId === null) return { type: 'AWS_OWNED_KEY' };
  return {
    type: 'CUSTOMER_MANAGED_KMS_KEY',
    kmsKeyId,
    kmsDataKeyReusePeriodSeconds: stored?.kmsDataKeyReusePeriodSeconds,
  };
}

/** Runs a save that writes to a log group. A log group made for it goes when the save fails. */
async function withLogGroup<Result>(
  context: StepFunctionsContext,
  logging: LoggingSettings | undefined,
  save: () => Promise<Result>,
): Promise<Result> {
  const name = logging && logging.level !== 'OFF' ? logging.logGroupName : null;
  if (name === null) return save();
  return withReportedRollback('Delete it in CloudWatch.', async (onFailure) => {
    if (await ensureLogGroup(context.logs(), name)) {
      onFailure(() => deleteLogGroup(context.logs(), name), `The new log group ${name} was kept.`);
    }
    return save();
  });
}

/**
 * With the name, the definition and the configuration of an existing state machine, Step Functions
 * answers that one and drops the role and the tags. The user would take it for the new one.
 */
async function assertNameIsFree(context: StepFunctionsContext, name: string): Promise<void> {
  const arn = await stateMachineArn(context, name);
  const existing = await unlessGone(() =>
    context
      .sfn()
      .send(
        new DescribeStateMachineCommand({ stateMachineArn: arn, includedData: 'METADATA_ONLY' }),
      ),
  );
  // For one that is being deleted, Step Functions has an error of its own
  if (existing === null || existing.status === 'DELETING') return;
  throw conflictError(
    'StateMachineAlreadyExists',
    `A state machine with the name ${name} already exists.`,
  );
}

export async function createStateMachine(
  context: StepFunctionsContext,
  input: CreateStateMachineInput,
): Promise<{ name: string; arn: string }> {
  const { name, type, definition, roleArn, logging, isTracingEnabled, kmsKeyId } = input;
  await assertNameIsFree(context, name);
  const loggingConfiguration = await toLoggingConfiguration(context, logging);
  const { stateMachineArn: arn } = await withLogGroup(context, logging, () =>
    context.sfn().send(
      new CreateStateMachineCommand({
        name,
        type,
        definition,
        roleArn,
        loggingConfiguration,
        tracingConfiguration: { enabled: isTracingEnabled },
        encryptionConfiguration: toEncryptionConfiguration(kmsKeyId),
        tags: toTagList(input.tags ?? {}),
        publish: input.publishesVersion,
      }),
    ),
  );
  return { name, arn: arn ?? '' };
}

/** Settings that are lost when a save replaces them. The others are single values: the last wins. */
const PROTECTED_SETTINGS = ['definition', 'logging', 'kmsKeyId'] as const;

/**
 * Refuses a save that would undo a change made elsewhere. The definition counts as text: a save
 * that only changed its layout would put the old content back too.
 */
function assertNotChangedElsewhere(
  name: string,
  current: StateMachineSettings,
  { loaded = {}, ...edited }: UpdateStateMachineInput,
): void {
  for (const setting of PROTECTED_SETTINGS) {
    const [opened, stored, wanted] = [loaded[setting], current[setting], edited[setting]];
    if (opened === undefined || wanted === undefined) continue;
    if (isDeepStrictEqual(stored, opened) || isDeepStrictEqual(stored, wanted)) continue;
    throw changedSinceOpenedError(`The state machine ${name}`);
  }
}

/** Sends only the settings that differ from the stored ones. */
export async function updateStateMachine(
  context: StepFunctionsContext,
  name: string,
  input: UpdateStateMachineInput,
): Promise<void> {
  const arn = await stateMachineArn(context, name);
  const stored = await context
    .sfn()
    .send(new DescribeStateMachineCommand({ stateMachineArn: arn }));
  const current = toSettings(stored);
  assertNotChangedElsewhere(name, current, input);

  const isChanged = (setting: keyof StateMachineSettings) =>
    input[setting] !== undefined && !isDeepStrictEqual(input[setting], current[setting]);
  const { logging, kmsKeyId = null } = input;
  const isEncryptionChanged = isChanged('kmsKeyId');
  const changes = {
    // Step Functions encrypts the definition anew, so a change of the key takes the definition too
    ...((isChanged('definition') || isEncryptionChanged) && {
      definition: input.definition ?? current.definition,
    }),
    ...(isChanged('roleArn') && { roleArn: input.roleArn }),
    ...(logging &&
      isChanged('logging') && {
        loggingConfiguration: await toLoggingConfiguration(
          context,
          logging,
          stored.loggingConfiguration,
        ),
      }),
    ...(isChanged('isTracingEnabled') && {
      tracingConfiguration: { enabled: input.isTracingEnabled },
    }),
    ...(isEncryptionChanged && {
      encryptionConfiguration: toEncryptionConfiguration(kmsKeyId, stored.encryptionConfiguration),
    }),
  };
  if (Object.keys(changes).length === 0) return;
  await withLogGroup(context, changes.loggingConfiguration && logging, () =>
    context.sfn().send(new UpdateStateMachineCommand({ stateMachineArn: arn, ...changes })),
  );
}

export async function deleteStateMachine(
  context: StepFunctionsContext,
  name: string,
): Promise<void> {
  await context
    .sfn()
    .send(new DeleteStateMachineCommand({ stateMachineArn: await stateMachineArn(context, name) }));
}

export async function setStateMachineTags(
  context: StepFunctionsContext,
  name: string,
  change: TagsChange,
): Promise<void> {
  const resourceArn = await stateMachineArn(context, name);
  const { tags } = await context.sfn().send(new ListTagsForResourceCommand({ resourceArn }));
  await saveTags(toTagMap(tags), change, {
    remove: (tagKeys) => context.sfn().send(new UntagResourceCommand({ resourceArn, tagKeys })),
    set: (changed) =>
      context.sfn().send(new TagResourceCommand({ resourceArn, tags: toTagList(changed) })),
  });
}

export async function validateDefinition(
  context: StepFunctionsContext,
  definition: string,
  type: StateMachineType,
): Promise<ValidationDto> {
  const { result, diagnostics, truncated } = await context.sfn().send(
    new ValidateStateMachineDefinitionCommand({
      definition,
      type,
      severity: 'WARNING',
      maxResults: MAX_DIAGNOSTICS,
    }),
  );
  return {
    isValid: result === 'OK',
    diagnostics: (diagnostics ?? []).map(({ severity, code, message, location }) => {
      const position = JSON_POSITION_PATTERN.exec(location ?? '');
      return {
        severity: severity ?? 'ERROR',
        code: code ?? '',
        message: readableMessage(message ?? ''),
        location: location?.startsWith('/') ? location : null,
        line: position ? Number(position[1]) : null,
        column: position ? Number(position[2]) : null,
      };
    }),
    isTruncated: truncated ?? false,
  };
}
