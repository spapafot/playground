import { BedrockAgentClient, GetKnowledgeBaseCommand } from '@aws-sdk/client-bedrock-agent';
import {
  BedrockAgentRuntimeClient,
  RetrieveAndGenerateCommand,
  RetrieveCommand,
  ValidationException,
} from '@aws-sdk/client-bedrock-agent-runtime';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestBedrockContext, withApiErrors } from '../bedrock-test-context.js';
import { createKnowledgeBasesRoutes } from './routes.js';

const agentMock = mockClient(BedrockAgentClient);
const runtimeMock = mockClient(BedrockAgentRuntimeClient);
const routes = withApiErrors(createKnowledgeBasesRoutes(createTestBedrockContext()));

const KB_ID = 'KB12345678';
const MODEL_ARN = 'arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-pro-v1:0';
const SESSION_ID = '11111111-2222-3333-4444-555555555555';
const URI = 's3://lc-docs/leave.txt';
const TEXT = 'Employees get 25 days of leave.';
const SETTINGS = {
  numberOfResults: 3,
  searchType: 'HYBRID',
  filter: { key: 'team', operator: 'equals', value: 'hr' },
};
const FILTER = { equals: { key: 'team', value: 'hr' } };
const CHUNK = {
  content: { type: 'TEXT' as const, text: TEXT },
  location: { type: 'S3' as const, s3Location: { uri: URI } },
  metadata: { team: 'hr' },
};

function answerType(type: 'MANAGED' | 'VECTOR'): void {
  agentMock.on(GetKnowledgeBaseCommand).resolves({
    knowledgeBase: {
      knowledgeBaseId: KB_ID,
      name: 'lc-kb',
      knowledgeBaseArn: undefined,
      roleArn: undefined,
      status: 'ACTIVE',
      createdAt: undefined,
      updatedAt: undefined,
      knowledgeBaseConfiguration: { type },
    },
  });
}

beforeEach(() => {
  agentMock.reset();
  runtimeMock.reset();
});

describe('POST /knowledge-bases/:id/retrieve', () => {
  it('should answer the chunks with their source, score and metadata', async () => {
    answerType('VECTOR');
    runtimeMock
      .on(RetrieveCommand)
      .resolves({ retrievalResults: [{ ...CHUNK, score: 0.5 }, { content: undefined }] });

    const { status, body } = await callRoute(routes, `/knowledge-bases/${KB_ID}/retrieve`, 'POST', {
      query: 'leave',
    });

    expect(status).toBe(200);
    expect(body).toEqual({
      chunks: [
        { text: TEXT, source: URI, score: 0.5, metadata: { team: 'hr' } },
        { text: '', source: null, score: null, metadata: {} },
      ],
    });
  });

  it('should send the search type to a knowledge base with a vector store', async () => {
    answerType('VECTOR');
    runtimeMock.on(RetrieveCommand).resolves({});

    await callRoute(routes, `/knowledge-bases/${KB_ID}/retrieve`, 'POST', {
      query: 'leave',
      settings: SETTINGS,
    });

    expect(runtimeMock.commandCalls(RetrieveCommand)[0]?.args[0].input).toEqual({
      knowledgeBaseId: KB_ID,
      retrievalQuery: { text: 'leave' },
      retrievalConfiguration: {
        vectorSearchConfiguration: {
          numberOfResults: 3,
          overrideSearchType: 'HYBRID',
          filter: FILTER,
        },
      },
    });
  });

  it('should send the managed settings, without a search type, to a managed one', async () => {
    answerType('MANAGED');
    runtimeMock.on(RetrieveCommand).resolves({});

    await callRoute(routes, `/knowledge-bases/${KB_ID}/retrieve`, 'POST', {
      query: 'leave',
      settings: SETTINGS,
    });

    expect(
      runtimeMock.commandCalls(RetrieveCommand)[0]?.args[0].input.retrievalConfiguration,
    ).toEqual({ managedSearchConfiguration: { numberOfResults: 3, filter: FILTER } });
  });

  it.each(['', '   ', 'x'.repeat(20_001)])(
    'should refuse a query of a wrong length',
    async (query) => {
      const { status } = await callRoute(routes, `/knowledge-bases/${KB_ID}/retrieve`, 'POST', {
        query,
      });

      expect(status).toBe(400);
      expect(runtimeMock.calls()).toHaveLength(0);
    },
  );
});

describe('POST /knowledge-bases/:id/retrieve-and-generate', () => {
  const path = `/knowledge-bases/${KB_ID}/retrieve-and-generate`;

  it('should go on with a session and answer the text with its citations', async () => {
    answerType('MANAGED');
    runtimeMock.on(RetrieveAndGenerateCommand).resolves({
      sessionId: SESSION_ID,
      output: { text: `Notice. ${TEXT}` },
      citations: [
        {
          generatedResponsePart: { textResponsePart: { text: TEXT, span: { start: 8, end: 39 } } },
          retrievedReferences: [CHUNK],
        },
      ],
    });

    const { status, body } = await callRoute(routes, path, 'POST', {
      query: 'leave',
      modelArn: MODEL_ARN,
      sessionId: SESSION_ID,
    });

    expect(status).toBe(200);
    expect(body).toEqual({
      response: {
        sessionId: SESSION_ID,
        text: `Notice. ${TEXT}`,
        citations: [
          {
            text: TEXT,
            sources: [{ text: TEXT, source: URI, score: null, metadata: { team: 'hr' } }],
          },
        ],
      },
    });
    expect(runtimeMock.commandCalls(RetrieveAndGenerateCommand)[0]?.args[0].input).toEqual({
      sessionId: SESSION_ID,
      input: { text: 'leave' },
      retrieveAndGenerateConfiguration: {
        type: 'KNOWLEDGE_BASE',
        knowledgeBaseConfiguration: {
          knowledgeBaseId: KB_ID,
          modelArn: MODEL_ARN,
          retrievalConfiguration: { managedSearchConfiguration: {} },
        },
      },
    });
  });

  it('should send the prompts and the inference parameters of both model calls', async () => {
    answerType('VECTOR');
    runtimeMock.on(RetrieveAndGenerateCommand).resolves({ sessionId: SESSION_ID });

    const { status } = await callRoute(routes, path, 'POST', {
      query: 'leave',
      modelArn: MODEL_ARN,
      generation: {
        promptTemplate: 'Answer from $search_results$',
        maxTokens: 512,
        stopSequences: ['END'],
        temperature: 0,
        topP: 0.9,
      },
      orchestration: { maxTokens: 256 },
    });

    expect(status).toBe(200);
    const { retrieveAndGenerateConfiguration } =
      runtimeMock.commandCalls(RetrieveAndGenerateCommand)[0]?.args[0].input ?? {};
    expect(retrieveAndGenerateConfiguration?.knowledgeBaseConfiguration).toMatchObject({
      generationConfiguration: {
        promptTemplate: { textPromptTemplate: 'Answer from $search_results$' },
        inferenceConfig: {
          textInferenceConfig: {
            maxTokens: 512,
            stopSequences: ['END'],
            temperature: 0,
            topP: 0.9,
          },
        },
      },
      orchestrationConfiguration: {
        inferenceConfig: { textInferenceConfig: { maxTokens: 256 } },
      },
    });
  });

  it.each([
    { maxTokens: 0 },
    { temperature: 1.1 },
    { topP: -1 },
    { stopSequences: ['a', 'b', 'c', 'd', 'e'] },
    { promptTemplate: 'x'.repeat(4001) },
  ])('should refuse generation settings out of range', async (generation) => {
    const { status } = await callRoute(routes, path, 'POST', {
      query: 'leave',
      modelArn: MODEL_ARN,
      generation,
    });

    expect(status).toBe(400);
    expect(runtimeMock.calls()).toHaveLength(0);
  });

  it('should pass on why Bedrock refused the question', async () => {
    answerType('VECTOR');
    runtimeMock.on(RetrieveAndGenerateCommand).rejects(
      new ValidationException({
        message: 'Session with Id x is not valid.',
        $metadata: { httpStatusCode: 400 },
      }),
    );

    const { status, body } = await callRoute(routes, path, 'POST', {
      query: 'leave',
      modelArn: MODEL_ARN,
      sessionId: 'x',
    });

    expect(status).toBe(400);
    expect(body).toEqual({
      error: { code: 'ValidationException', message: 'Session with Id x is not valid.' },
    });
  });

  it('should ask for a model', async () => {
    const { status } = await callRoute(routes, path, 'POST', { query: 'leave' });

    expect(status).toBe(400);
  });
});
