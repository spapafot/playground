import { CreateLogGroupCommand } from '@aws-sdk/client-cloudwatch-logs';
import {
  DeleteTaskDefinitionsCommand,
  DeregisterTaskDefinitionCommand,
  DescribeTaskDefinitionCommand,
  ListTagsForResourceCommand,
  ListTaskDefinitionFamiliesCommand,
  ListTaskDefinitionsCommand,
  RegisterTaskDefinitionCommand,
  TagResourceCommand,
  UntagResourceCommand,
  type ContainerDefinition,
  type RegisterTaskDefinitionCommandInput,
  type Tag,
  type TaskDefinition,
} from '@aws-sdk/client-ecs';
import { diffTags } from '../../shared/tags.js';
import type { EcsContext } from '../ecs-context.js';
import { conflict, notFound } from '../ecs-common.js';

/** The family filter of the list; ListTaskDefinitionFamilies takes exactly these. */
export type FamilyStatusFilter = 'ACTIVE' | 'INACTIVE' | 'ALL';

/** The statuses a revision can have; ListTaskDefinitions lists one at a time. */
const REVISION_STATUSES = ['ACTIVE', 'INACTIVE', 'DELETE_IN_PROGRESS'] as const;
type RevisionStatus = (typeof REVISION_STATUSES)[number];

const AWSLOGS_DRIVER = 'awslogs';
const AWSLOGS_GROUP_OPTION = 'awslogs-group';
const LOG_GROUP_EXISTS = 'ResourceAlreadyExistsException';

/** The failure reason DeleteTaskDefinitions gives for a revision that never existed. */
const MISSING_FAILURE_REASON = 'MISSING';

export interface TaskDefinitionFamilySummary {
  family: string;
  /** The family's newest revision in any status, deleted ones included. */
  latestRevision: number;
  /** Its status: ACTIVE, INACTIVE or DELETE_IN_PROGRESS. */
  status: string;
  /** The newest ACTIVE revision, the one to run or deploy; null when none is active. */
  latestActiveRevision: number | null;
}

export interface TaskDefinitionRevisionSummary {
  revision: number;
  status: string;
  taskDefinitionArn: string;
  registeredAt: string | null;
  deregisteredAt: string | null;
}

export interface TaskDefinitionDetail {
  /** The task definition as DescribeTaskDefinition returns it. */
  taskDefinition: TaskDefinition;
  tags: Record<string, string>;
}

/** The revision number at the end of a task definition ARN (".../family:3"). */
export function revisionOfArn(taskDefinitionArn: string): number {
  return Number(taskDefinitionArn.slice(taskDefinitionArn.lastIndexOf(':') + 1));
}

/** family:revision, the short form every task definition operation accepts. */
function revisionReference(family: string, revision: number): string {
  return `${family}:${revision}`;
}

function toTagMap(tags: Tag[] | undefined): Record<string, string> {
  return Object.fromEntries((tags ?? []).map((tag) => [tag.key ?? '', tag.value ?? '']));
}

async function listFamilyNames(context: EcsContext, status: FamilyStatusFilter): Promise<string[]> {
  const families: string[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .ecs()
      .send(new ListTaskDefinitionFamiliesCommand({ status, nextToken }));
    families.push(...(response.families ?? []));
    nextToken = response.nextToken;
  } while (nextToken);
  return families;
}

/** Revision ARNs of one family in one status, newest first. familyPrefix matches whole names. */
async function listRevisionArns(
  context: EcsContext,
  family: string,
  status: RevisionStatus,
  maxResults?: number,
): Promise<string[]> {
  const arns: string[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.ecs().send(
      new ListTaskDefinitionsCommand({
        familyPrefix: family,
        status,
        sort: 'DESC',
        maxResults,
        nextToken,
      }),
    );
    arns.push(...(response.taskDefinitionArns ?? []));
    nextToken = maxResults === undefined ? response.nextToken : undefined;
  } while (nextToken);
  return arns;
}

async function summarizeFamily(
  context: EcsContext,
  family: string,
): Promise<TaskDefinitionFamilySummary | null> {
  const newestByStatus = await Promise.all(
    REVISION_STATUSES.map(async (status) => {
      const [newestArn] = await listRevisionArns(context, family, status, 1);
      return newestArn === undefined ? null : { status, revision: revisionOfArn(newestArn) };
    }),
  );
  const found = newestByStatus.filter((entry) => entry !== null);
  if (found.length === 0) return null;
  const newest = found.reduce((latest, entry) =>
    entry.revision > latest.revision ? entry : latest,
  );
  const active = found.find((entry) => entry.status === 'ACTIVE');
  return {
    family,
    latestRevision: newest.revision,
    status: newest.status,
    latestActiveRevision: active?.revision ?? null,
  };
}

/**
 * The families with the given status, each with its newest revision. The emulator keeps a family
 * whose revisions were all deleted, listed as INACTIVE; its newest revision is DELETE_IN_PROGRESS.
 */
export async function listTaskDefinitionFamilies(
  context: EcsContext,
  status: FamilyStatusFilter,
): Promise<TaskDefinitionFamilySummary[]> {
  const families = await listFamilyNames(context, status);
  const summaries = await Promise.all(families.map((family) => summarizeFamily(context, family)));
  return summaries.filter((summary) => summary !== null);
}

/** Every revision of a family in every status, newest first. */
export async function listRevisions(
  context: EcsContext,
  family: string,
): Promise<TaskDefinitionRevisionSummary[]> {
  const arnsByStatus = await Promise.all(
    REVISION_STATUSES.map((status) => listRevisionArns(context, family, status)),
  );
  const arns = arnsByStatus.flat();
  if (arns.length === 0) {
    throw notFound(
      'TaskDefinitionNotFound',
      `The task definition family ${family} does not exist.`,
    );
  }
  // ListTaskDefinitions returns only ARNs; the dates need one DescribeTaskDefinition each
  const revisions = await Promise.all(
    arns.map(async (arn) => {
      const response = await context
        .ecs()
        .send(new DescribeTaskDefinitionCommand({ taskDefinition: arn }));
      const taskDefinition = response.taskDefinition;
      return {
        revision: revisionOfArn(arn),
        status: taskDefinition?.status ?? 'ACTIVE',
        taskDefinitionArn: arn,
        registeredAt: taskDefinition?.registeredAt?.toISOString() ?? null,
        deregisteredAt: taskDefinition?.deregisteredAt?.toISOString() ?? null,
      };
    }),
  );
  return revisions.sort((first, second) => second.revision - first.revision);
}

export async function getTaskDefinition(
  context: EcsContext,
  family: string,
  revision: number,
): Promise<TaskDefinitionDetail> {
  const response = await context.ecs().send(
    new DescribeTaskDefinitionCommand({
      taskDefinition: revisionReference(family, revision),
      include: ['TAGS'],
    }),
  );
  if (!response.taskDefinition) {
    throw notFound(
      'TaskDefinitionNotFound',
      `The task definition ${family}:${revision} does not exist.`,
    );
  }
  return { taskDefinition: response.taskDefinition, tags: toTagMap(response.tags) };
}

/** Registers the next revision of the input's family (a new family starts at 1). */
/** The log groups the containers' awslogs configurations name, each once. */
export function awslogsGroupNames(containers: ContainerDefinition[] | undefined): string[] {
  const names = (containers ?? [])
    .filter((container) => container.logConfiguration?.logDriver === AWSLOGS_DRIVER)
    .map((container) => container.logConfiguration?.options?.[AWSLOGS_GROUP_OPTION])
    .filter((name): name is string => Boolean(name));
  return [...new Set(names)];
}

/**
 * Creates the awslogs log groups that do not exist yet, with Playground's own credentials. The
 * emulator checks the task execution role as AWS does, and AWS's default role
 * (AmazonECSTaskExecutionRolePolicy) may not create log groups, so a task whose
 * "awslogs-create-group" has to make the group never starts. Runs before RegisterTaskDefinition so
 * that a retry after a refused request finds the group in place.
 */
async function createAwslogsGroups(context: EcsContext, input: RegisterTaskDefinitionCommandInput) {
  for (const logGroupName of awslogsGroupNames(input.containerDefinitions)) {
    try {
      await context.logs().send(new CreateLogGroupCommand({ logGroupName }));
    } catch (error) {
      if (!(error instanceof Error && error.name === LOG_GROUP_EXISTS)) throw error;
    }
  }
}

/**
 * Registers a revision. With createLogGroups, as the console's create pages do with "Use log
 * collection", the awslogs log groups are created first.
 */
export async function registerTaskDefinition(
  context: EcsContext,
  input: RegisterTaskDefinitionCommandInput,
  options: { createLogGroups?: boolean } = {},
): Promise<TaskDefinitionDetail> {
  if (options.createLogGroups) await createAwslogsGroups(context, input);
  const response = await context.ecs().send(new RegisterTaskDefinitionCommand(input));
  if (!response.taskDefinition) {
    throw new Error('RegisterTaskDefinition returned no task definition.');
  }
  return { taskDefinition: response.taskDefinition, tags: toTagMap(response.tags) };
}

/** Marks the revision INACTIVE; running tasks and services keep it. */
export async function deregisterTaskDefinition(
  context: EcsContext,
  family: string,
  revision: number,
): Promise<TaskDefinition> {
  const response = await context
    .ecs()
    .send(
      new DeregisterTaskDefinitionCommand({ taskDefinition: revisionReference(family, revision) }),
    );
  if (!response.taskDefinition) {
    throw notFound(
      'TaskDefinitionNotFound',
      `The task definition ${family}:${revision} does not exist.`,
    );
  }
  return response.taskDefinition;
}

/**
 * Deletes an INACTIVE revision; it stays DELETE_IN_PROGRESS. DeleteTaskDefinitions reports a
 * refused revision as a failure entry, not an error, so that entry becomes one here.
 */
export async function deleteTaskDefinition(
  context: EcsContext,
  family: string,
  revision: number,
): Promise<void> {
  const response = await context
    .ecs()
    .send(
      new DeleteTaskDefinitionsCommand({ taskDefinitions: [revisionReference(family, revision)] }),
    );
  const failure = response.failures?.[0];
  if (!failure) return;
  if (failure.reason === MISSING_FAILURE_REASON) {
    throw notFound(
      'TaskDefinitionNotFound',
      `The task definition ${family}:${revision} does not exist.`,
    );
  }
  throw conflict(
    'TaskDefinitionConflict',
    failure.reason ?? 'The task definition could not be deleted.',
  );
}

/** Replaces the revision's tags with the given set, the way the console's Manage tags saves. */
export async function setTaskDefinitionTags(
  context: EcsContext,
  family: string,
  revision: number,
  tags: Record<string, string>,
): Promise<void> {
  const { taskDefinition } = await getTaskDefinition(context, family, revision);
  const resourceArn = taskDefinition.taskDefinitionArn ?? '';
  const current = await context.ecs().send(new ListTagsForResourceCommand({ resourceArn }));
  const { removedKeys, changedTags } = diffTags(toTagMap(current.tags), tags);
  if (removedKeys.length > 0) {
    await context.ecs().send(new UntagResourceCommand({ resourceArn, tagKeys: removedKeys }));
  }
  const changedEntries = Object.entries(changedTags);
  if (changedEntries.length > 0) {
    await context.ecs().send(
      new TagResourceCommand({
        resourceArn,
        tags: changedEntries.map(([key, value]) => ({ key, value })),
      }),
    );
  }
}
