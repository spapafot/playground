import { randomUUID } from 'node:crypto';
import {
  BatchCreateMemoryRecordsCommand,
  BatchUpdateMemoryRecordsCommand,
  DeleteMemoryRecordCommand,
  GetMemoryRecordCommand,
  ListMemoryRecordsCommand,
  type MemoryRecord,
  type MemoryRecordOutput,
  type MemoryRecordSummary,
  RetrieveMemoryRecordsCommand,
} from '@aws-sdk/client-bedrock-agentcore';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { AgentCoreContext } from '../agentcore-context.js';
import { listOf, toIsoString } from '../identity-memory/identity-memory-format.js';

const HTTP_BAD_REQUEST = 400;
/** The most that one search answers. */
const MAX_SEARCH_RESULTS = 100;

export interface MemoryRecordDto {
  id: string;
  text: string;
  namespaces: string[];
  /** The strategy that the record belongs to; the service answers "CUSTOM" for none. */
  strategyId: string | null;
  /** How well the record matches the search, from 0 to 1. Null in a plain list. */
  score: number | null;
  createdAt: string | null;
}

export interface CreateMemoryRecordInput {
  text: string;
  namespace: string;
  strategyId?: string;
}

export interface UpdateMemoryRecordInput {
  text: string;
  /** The text that the form was opened with. */
  loaded?: { text: string };
}

function toMemoryRecordDto(
  record: MemoryRecordSummary | MemoryRecord | undefined,
): MemoryRecordDto {
  return {
    id: record?.memoryRecordId ?? '',
    text: record?.content?.text ?? '',
    namespaces: listOf(record?.namespaces),
    strategyId: record?.memoryStrategyId ?? null,
    score: record && 'score' in record ? (record.score ?? null) : null,
    createdAt: toIsoString(record?.createdAt),
  };
}

/** The batch operations answer 200 for a record that they refused. */
function assertSaved(failedRecords: MemoryRecordOutput[] | undefined): void {
  const [failure] = listOf(failedRecords);
  if (!failure) return;
  throw Object.assign(new Error(failure.errorMessage ?? 'The memory record was refused.'), {
    name: 'MemoryRecordRefused',
    $metadata: { httpStatusCode: failure.errorCode ?? HTTP_BAD_REQUEST },
  });
}

/** The records under a namespace path, "/" for all. With a query, the best matches first. */
export async function listMemoryRecords(
  context: AgentCoreContext,
  memoryId: string,
  { namespacePath, query }: { namespacePath: string; query?: string },
): Promise<MemoryRecordDto[]> {
  const records: MemoryRecordSummary[] = [];
  let nextToken: string | undefined;
  do {
    const page = { memoryId, namespacePath, nextToken };
    const response = query
      ? await context.data().send(
          new RetrieveMemoryRecordsCommand({
            ...page,
            searchCriteria: { searchQuery: query, topK: MAX_SEARCH_RESULTS },
          }),
        )
      : await context.data().send(new ListMemoryRecordsCommand(page));
    records.push(...listOf(response.memoryRecordSummaries));
    nextToken = response.nextToken;
  } while (nextToken);
  return records.map(toMemoryRecordDto);
}

export async function getMemoryRecord(
  context: AgentCoreContext,
  memoryId: string,
  memoryRecordId: string,
): Promise<MemoryRecordDto> {
  const response = await context
    .data()
    .send(new GetMemoryRecordCommand({ memoryId, memoryRecordId }));
  return toMemoryRecordDto(response.memoryRecord);
}

export async function createMemoryRecord(
  context: AgentCoreContext,
  memoryId: string,
  { text, namespace, strategyId }: CreateMemoryRecordInput,
): Promise<MemoryRecordDto> {
  const { successfulRecords, failedRecords } = await context.data().send(
    new BatchCreateMemoryRecordsCommand({
      memoryId,
      records: [
        {
          requestIdentifier: randomUUID(),
          namespaces: [namespace],
          content: { text },
          timestamp: new Date(),
          memoryStrategyId: strategyId,
        },
      ],
    }),
  );
  assertSaved(failedRecords);
  return getMemoryRecord(context, memoryId, successfulRecords?.[0]?.memoryRecordId ?? '');
}

/** Sends the text alone: the namespaces, the strategy and the metadata of the record stay. */
export async function updateMemoryRecord(
  context: AgentCoreContext,
  memoryId: string,
  memoryRecordId: string,
  { text, loaded }: UpdateMemoryRecordInput,
): Promise<MemoryRecordDto> {
  const current = await getMemoryRecord(context, memoryId, memoryRecordId);
  assertLoadedState('The memory record', loaded, { text: current.text });
  const { failedRecords } = await context.data().send(
    new BatchUpdateMemoryRecordsCommand({
      memoryId,
      records: [{ memoryRecordId, timestamp: new Date(), content: { text } }],
    }),
  );
  assertSaved(failedRecords);
  return getMemoryRecord(context, memoryId, memoryRecordId);
}

export async function deleteMemoryRecord(
  context: AgentCoreContext,
  memoryId: string,
  memoryRecordId: string,
): Promise<void> {
  await context.data().send(new DeleteMemoryRecordCommand({ memoryId, memoryRecordId }));
}
