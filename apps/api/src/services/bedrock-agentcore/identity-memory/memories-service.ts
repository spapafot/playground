import {
  CreateMemoryCommand,
  DeleteMemoryCommand,
  GetMemoryCommand,
  ListMemoriesCommand,
  type Memory,
  type MemoryStrategy,
  type MemoryStrategyInput,
  type MemorySummary,
  ResourceNotFoundException,
  UpdateMemoryCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { assertLoadedState, changedSinceOpenedError } from '../../shared/loaded-state.js';
import type { AgentCoreContext } from '../agentcore-context.js';
import { listOf, nonEmpty, toIsoString } from './identity-memory-format.js';

/** The built-in long-term strategies Playground creates; custom and episodic ones are left out. */
export const MEMORY_STRATEGY_TYPES = ['SEMANTIC', 'SUMMARIZATION', 'USER_PREFERENCE'] as const;
export type MemoryStrategyTypeValue = (typeof MEMORY_STRATEGY_TYPES)[number];

/** A memory id is "<name>-<10 characters>". */
const MEMORY_ID_SUFFIX = /-[a-z0-9]{10}$/i;

export interface MemoryStrategyDto {
  id: string;
  name: string;
  type: string | null;
  description: string | null;
  namespaces: string[];
  status: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface MemoryDto {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  status: string | null;
  failureReason: string | null;
  /** Days before short-term events expire. */
  eventExpiryDays: number | null;
  executionRoleArn: string | null;
  encryptionKeyArn: string | null;
  /** The resource that manages the memory (a harness), when there is one. */
  managedBy: string | null;
  strategies: MemoryStrategyDto[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface MemoryStrategyFields {
  type: MemoryStrategyTypeValue;
  name: string;
  description?: string;
  /** Empty or left out: the emulator fills in the type's default namespace. */
  namespaces?: string[];
}

export interface CreateMemoryInput {
  name: string;
  description?: string;
  eventExpiryDays: number;
  executionRoleArn?: string;
  strategies: MemoryStrategyFields[];
}

export interface ModifyMemoryStrategyFields {
  id: string;
  description?: string;
  namespaces?: string[];
  loaded?: Pick<MemoryStrategyDto, 'description' | 'namespaces'>;
}

export interface UpdateMemoryInput {
  description?: string;
  eventExpiryDays?: number;
  addStrategies?: MemoryStrategyFields[];
  modifyStrategies?: ModifyMemoryStrategyFields[];
  deleteStrategyIds?: string[];
}

export function toMemoryStrategyDto(strategy: MemoryStrategy): MemoryStrategyDto {
  return {
    id: strategy.strategyId ?? '',
    name: strategy.name ?? '',
    type: strategy.type ?? null,
    description: strategy.description ?? null,
    namespaces: listOf(strategy.namespaces),
    status: strategy.status ?? null,
    createdAt: toIsoString(strategy.createdAt),
    updatedAt: toIsoString(strategy.updatedAt),
  };
}

export function toMemoryDto(memory: Memory | undefined): MemoryDto {
  return {
    id: memory?.id ?? '',
    arn: memory?.arn ?? '',
    name: memory?.name ?? '',
    description: memory?.description ?? null,
    status: memory?.status ?? null,
    failureReason: memory?.failureReason ?? null,
    eventExpiryDays: memory?.eventExpiryDuration ?? null,
    executionRoleArn: memory?.memoryExecutionRoleArn ?? null,
    encryptionKeyArn: memory?.encryptionKeyArn ?? null,
    managedBy: memory?.managedByResourceArn ?? null,
    strategies: listOf(memory?.strategies).map(toMemoryStrategyDto),
    createdAt: toIsoString(memory?.createdAt),
    updatedAt: toIsoString(memory?.updatedAt),
  };
}

/** What a list entry alone says, for a memory that is gone before it could be read. */
export function toMemoryDtoFromSummary(summary: MemorySummary): MemoryDto {
  const id = summary.id ?? '';
  return {
    ...toMemoryDto(undefined),
    id,
    arn: summary.arn ?? '',
    name: id.replace(MEMORY_ID_SUFFIX, ''),
    status: summary.status ?? null,
    managedBy: summary.managedByResourceArn ?? null,
    createdAt: toIsoString(summary.createdAt),
    updatedAt: toIsoString(summary.updatedAt),
  };
}

export function toMemoryStrategyInput(strategy: MemoryStrategyFields): MemoryStrategyInput {
  const fields = {
    name: strategy.name,
    description: strategy.description || undefined,
    namespaces: nonEmpty(strategy.namespaces),
  };
  switch (strategy.type) {
    case 'SEMANTIC':
      return { semanticMemoryStrategy: fields };
    case 'SUMMARIZATION':
      return { summaryMemoryStrategy: fields };
    case 'USER_PREFERENCE':
      return { userPreferenceMemoryStrategy: fields };
  }
}

export async function getMemory(context: AgentCoreContext, memoryId: string): Promise<MemoryDto> {
  const response = await context.control().send(new GetMemoryCommand({ memoryId }));
  return toMemoryDto(response.memory);
}

/**
 * ListMemories returns only ids, statuses and dates, so each memory is read too. A memory that
 * finishes deleting between the two calls keeps what the list said instead of failing the list.
 */
async function readListedMemory(
  context: AgentCoreContext,
  summary: MemorySummary,
): Promise<MemoryDto> {
  try {
    return await getMemory(context, summary.id ?? '');
  } catch (error) {
    if (error instanceof ResourceNotFoundException) return toMemoryDtoFromSummary(summary);
    throw error;
  }
}

export async function listMemories(context: AgentCoreContext): Promise<MemoryDto[]> {
  const summaries: MemorySummary[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.control().send(new ListMemoriesCommand({ nextToken }));
    summaries.push(...listOf(response.memories));
    nextToken = response.nextToken;
  } while (nextToken);
  return Promise.all(summaries.map((summary) => readListedMemory(context, summary)));
}

/** Answers at once with the memory in CREATING; it is ACTIVE about a second later. */
export async function createMemory(
  context: AgentCoreContext,
  input: CreateMemoryInput,
): Promise<MemoryDto> {
  const response = await context.control().send(
    new CreateMemoryCommand({
      name: input.name,
      description: input.description || undefined,
      eventExpiryDuration: input.eventExpiryDays,
      memoryExecutionRoleArn: input.executionRoleArn || undefined,
      memoryStrategies: nonEmpty(input.strategies.map(toMemoryStrategyInput)),
    }),
  );
  return toMemoryDto(response.memory);
}

type StrategyChanges = Pick<
  UpdateMemoryInput,
  'addStrategies' | 'modifyStrategies' | 'deleteStrategyIds'
>;

function hasStrategyChanges(input: StrategyChanges): boolean {
  return Boolean(
    input.addStrategies?.length ||
    input.modifyStrategies?.length ||
    input.deleteStrategyIds?.length,
  );
}

/**
 * The changes to the strategies as they are now. The emulator refuses an update that names a
 * strategy that is gone, as if the memory was missing: that is a change elsewhere for one that the
 * user edited, and nothing more to do for one that the user removed.
 */
async function currentStrategyChanges(
  context: AgentCoreContext,
  memoryId: string,
  input: UpdateMemoryInput,
): Promise<StrategyChanges> {
  if (!input.modifyStrategies?.length && !input.deleteStrategyIds?.length) return input;
  const { name, strategies } = await getMemory(context, memoryId);
  const current = new Map(
    strategies
      .filter((strategy) => strategy.status !== 'DELETING')
      .map((strategy) => [strategy.id, strategy]),
  );
  for (const { id, loaded } of input.modifyStrategies ?? []) {
    const strategy = current.get(id);
    if (!strategy) throw changedSinceOpenedError(`The strategies of memory ${name}`);
    const { description, namespaces } = strategy;
    assertLoadedState(`Strategy ${strategy.name} of memory ${name}`, loaded, {
      description,
      namespaces,
    });
  }
  return {
    ...input,
    deleteStrategyIds: input.deleteStrategyIds?.filter((id) => current.has(id)),
  };
}

/** One UpdateMemory call; the memory is UPDATING until the strategy changes are applied. */
export async function updateMemory(
  context: AgentCoreContext,
  memoryId: string,
  input: UpdateMemoryInput,
): Promise<MemoryDto> {
  const changes = await currentStrategyChanges(context, memoryId, input);
  const memoryStrategies = hasStrategyChanges(changes)
    ? {
        addMemoryStrategies: nonEmpty(changes.addStrategies?.map(toMemoryStrategyInput)),
        modifyMemoryStrategies: nonEmpty(
          changes.modifyStrategies?.map((strategy) => ({
            memoryStrategyId: strategy.id,
            description: strategy.description || undefined,
            namespaces: nonEmpty(strategy.namespaces),
          })),
        ),
        deleteMemoryStrategies: nonEmpty(
          changes.deleteStrategyIds?.map((memoryStrategyId) => ({ memoryStrategyId })),
        ),
      }
    : undefined;
  const response = await context.control().send(
    new UpdateMemoryCommand({
      memoryId,
      // The emulator refuses an empty description (length at least 1)
      description: input.description || undefined,
      eventExpiryDuration: input.eventExpiryDays,
      memoryStrategies,
    }),
  );
  return toMemoryDto(response.memory);
}

export async function deleteMemory(context: AgentCoreContext, memoryId: string): Promise<void> {
  await context.control().send(new DeleteMemoryCommand({ memoryId }));
}
