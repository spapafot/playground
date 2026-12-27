import {
  BatchCreateMemoryRecordsCommand,
  BatchUpdateMemoryRecordsCommand,
  BedrockAgentCoreClient,
  CreateEventCommand,
  DeleteEventCommand,
  DeleteMemoryRecordCommand,
  type Event,
  GetMemoryRecordCommand,
  ListActorsCommand,
  ListEventsCommand,
  ListMemoryRecordsCommand,
  ListSessionsCommand,
  type MemoryRecord,
  RetrieveMemoryRecordsCommand,
} from '@aws-sdk/client-bedrock-agentcore';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestAgentCoreContext, withApiErrors } from '../agentcore-test-context.js';
import { createMemoryContentsRoutes } from './routes.js';

const dataMock = mockClient(BedrockAgentCoreClient);
const routes = withApiErrors(createMemoryContentsRoutes(createTestAgentCoreContext()));

const MEMORY_ID = 'notes-abcdefghij';
const PAGE = `/memories/${MEMORY_ID}`;
const ACTOR_ID = 'team/user-1';
const EVENT_ID = '0000001798193539345#368575a9';
const RECORD_ID = 'mem-000001a2-acb0-4821-8000-000000000026';
const CREATED_AT = new Date('2026-12-20T10:00:00Z');
const SESSION_QUERY = `actorId=${encodeURIComponent(ACTOR_ID)}&sessionId=s1`;

function event(overrides: Partial<Event> = {}): Event {
  return {
    memoryId: MEMORY_ID,
    actorId: ACTOR_ID,
    sessionId: 's1',
    eventId: EVENT_ID,
    eventTimestamp: CREATED_AT,
    payload: [{ conversational: { role: 'USER', content: { text: 'Hello' } } }],
    ...overrides,
  };
}

function record(overrides: Partial<MemoryRecord> = {}): MemoryRecord {
  return {
    memoryRecordId: RECORD_ID,
    content: { text: 'Likes tea' },
    memoryStrategyId: 'CUSTOM',
    namespaces: ['/users/1/'],
    createdAt: CREATED_AT,
    ...overrides,
  };
}

const RECORD_DTO = {
  id: RECORD_ID,
  text: 'Likes tea',
  namespaces: ['/users/1/'],
  strategyId: 'CUSTOM',
  score: null,
  createdAt: CREATED_AT.toISOString(),
};

beforeEach(() => {
  dataMock.reset();
});

describe('memory events', () => {
  it('should list the actors and the sessions of an actor across the pages', async () => {
    dataMock
      .on(ListActorsCommand)
      .resolvesOnce({ actorSummaries: [{ actorId: 'a' }], nextToken: 'next' })
      .resolvesOnce({ actorSummaries: [{ actorId: ACTOR_ID }] });
    dataMock.on(ListSessionsCommand, { memoryId: MEMORY_ID, actorId: ACTOR_ID }).resolves({
      sessionSummaries: [{ sessionId: 's1', actorId: ACTOR_ID, createdAt: CREATED_AT }],
    });

    const actors = await callRoute(routes, `${PAGE}/actors`);
    const sessions = await callRoute(
      routes,
      `${PAGE}/sessions?actorId=${encodeURIComponent(ACTOR_ID)}`,
    );

    expect(actors.body).toEqual({ actors: [{ id: 'a' }, { id: ACTOR_ID }] });
    expect(sessions.body).toEqual({
      sessions: [{ id: 's1', createdAt: CREATED_AT.toISOString() }],
    });
  });

  it('should list the messages and the stored data of a session', async () => {
    // The SDK reads a number that a double cannot hold as a BigInt, which its types don't say
    const blob = { step: 1, id: 12345678901234567890n as unknown as number };
    dataMock.on(ListEventsCommand).resolves({
      events: [event(), event({ eventId: 'blob', payload: [{ blob }] })],
    });
    const { body } = await callRoute(routes, `${PAGE}/events?${SESSION_QUERY}`);
    expect(body).toEqual({
      events: [
        {
          id: EVENT_ID,
          actorId: ACTOR_ID,
          sessionId: 's1',
          createdAt: CREATED_AT.toISOString(),
          parts: [{ role: 'USER', text: 'Hello' }],
        },
        expect.objectContaining({
          id: 'blob',
          parts: [{ role: null, text: '{"step":1,"id":12345678901234567890}' }],
        }),
      ],
    });
  });

  it('should create an event and leave the session to the service when none is given', async () => {
    dataMock.on(CreateEventCommand).resolves({ event: event() });
    const { status } = await callRoute(routes, `${PAGE}/events`, 'POST', {
      actorId: ACTOR_ID,
      role: 'USER',
      text: 'Hello',
    });
    expect(status).toBe(201);
    expect(dataMock.commandCalls(CreateEventCommand)[0]?.args[0].input).toEqual({
      memoryId: MEMORY_ID,
      actorId: ACTOR_ID,
      sessionId: undefined,
      eventTimestamp: expect.any(Date),
      payload: [{ conversational: { role: 'USER', content: { text: 'Hello' } } }],
    });
  });

  it('should delete an event of a session', async () => {
    dataMock.on(DeleteEventCommand).resolves({});
    const path = `${PAGE}/events/${encodeURIComponent(EVENT_ID)}?${SESSION_QUERY}`;
    expect((await callRoute(routes, path, 'DELETE')).status).toBe(204);
    expect(dataMock.commandCalls(DeleteEventCommand)[0]?.args[0].input).toEqual({
      memoryId: MEMORY_ID,
      eventId: EVENT_ID,
      actorId: ACTOR_ID,
      sessionId: 's1',
    });
  });

  it('should refuse an actor ID that the service does not take', async () => {
    const { status } = await callRoute(routes, `${PAGE}/events`, 'POST', {
      actorId: 'user 1',
      role: 'USER',
      text: 'Hello',
    });
    expect(status).toBe(400);
    expect(dataMock.calls()).toHaveLength(0);
  });
});

describe('memory records', () => {
  it('should list all records without a search', async () => {
    dataMock
      .on(ListMemoryRecordsCommand, { memoryId: MEMORY_ID, namespacePath: '/' })
      .resolves({ memoryRecordSummaries: [record()] });
    const { body } = await callRoute(routes, `${PAGE}/records`);
    expect(body).toEqual({ records: [RECORD_DTO] });
  });

  it('should search the records under a namespace path and answer their scores', async () => {
    dataMock
      .on(RetrieveMemoryRecordsCommand)
      .resolves({ memoryRecordSummaries: [{ ...record(), score: 0.5 }] });
    const { body } = await callRoute(routes, `${PAGE}/records?namespacePath=/users&query=tea`);
    expect(body).toEqual({ records: [{ ...RECORD_DTO, score: 0.5 }] });
    expect(dataMock.commandCalls(RetrieveMemoryRecordsCommand)[0]?.args[0].input).toMatchObject({
      namespacePath: '/users',
      searchCriteria: { searchQuery: 'tea', topK: 100 },
    });
  });

  it('should create a record and answer it as it is stored', async () => {
    dataMock.on(BatchCreateMemoryRecordsCommand).resolves({
      successfulRecords: [{ memoryRecordId: RECORD_ID, status: 'SUCCEEDED' }],
      failedRecords: [],
    });
    dataMock.on(GetMemoryRecordCommand).resolves({ memoryRecord: record() });
    const response = await callRoute(routes, `${PAGE}/records`, 'POST', {
      text: 'Likes tea',
      namespace: '/users/1',
    });
    expect(response).toEqual({ status: 201, body: { record: RECORD_DTO } });
    const [call] = dataMock.commandCalls(BatchCreateMemoryRecordsCommand);
    expect(call?.args[0].input.records).toEqual([
      {
        requestIdentifier: expect.any(String),
        namespaces: ['/users/1'],
        content: { text: 'Likes tea' },
        timestamp: expect.any(Date),
        memoryStrategyId: undefined,
      },
    ]);
  });

  it('should answer the reason when the service refuses a record', async () => {
    dataMock.on(BatchCreateMemoryRecordsCommand).resolves({
      successfulRecords: [],
      failedRecords: [
        {
          memoryRecordId: undefined,
          status: 'FAILED',
          errorCode: 404,
          errorMessage: 'Memory strategy id: gone does not exist.',
        },
      ],
    });
    const response = await callRoute(routes, `${PAGE}/records`, 'POST', {
      text: 'Likes tea',
      namespace: '/',
      strategyId: 'gone',
    });
    expect(response).toMatchObject({
      status: 404,
      body: { error: { message: 'Memory strategy id: gone does not exist.' } },
    });
  });

  it('should save the text alone, so the rest of the record stays', async () => {
    dataMock.on(GetMemoryRecordCommand).resolves({ memoryRecord: record() });
    dataMock
      .on(BatchUpdateMemoryRecordsCommand)
      .resolves({ successfulRecords: [], failedRecords: [] });
    const { status } = await callRoute(routes, `${PAGE}/records/${RECORD_ID}`, 'PATCH', {
      text: 'Likes coffee',
      loaded: { text: 'Likes tea' },
    });
    expect(status).toBe(200);
    const [call] = dataMock.commandCalls(BatchUpdateMemoryRecordsCommand);
    expect(call?.args[0].input.records).toEqual([
      {
        memoryRecordId: RECORD_ID,
        timestamp: expect.any(Date),
        content: { text: 'Likes coffee' },
      },
    ]);
  });

  it('should refuse a save when the text changed since the form was opened', async () => {
    dataMock
      .on(GetMemoryRecordCommand)
      .resolves({ memoryRecord: record({ content: { text: 'Likes water' } }) });
    const response = await callRoute(routes, `${PAGE}/records/${RECORD_ID}`, 'PATCH', {
      text: 'Likes coffee',
      loaded: { text: 'Likes tea' },
    });
    expect(response).toMatchObject({
      status: 409,
      body: { error: { code: 'ChangedSinceOpened' } },
    });
    expect(dataMock.commandCalls(BatchUpdateMemoryRecordsCommand)).toHaveLength(0);
  });

  it('should delete a record', async () => {
    dataMock.on(DeleteMemoryRecordCommand).resolves({ memoryRecordId: RECORD_ID });
    const { status } = await callRoute(routes, `${PAGE}/records/${RECORD_ID}`, 'DELETE');
    expect(status).toBe(204);
  });
});
