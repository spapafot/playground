import {
  AgenticRetrieveStreamCommand,
  type AgenticRetrieveStreamResponseOutput,
  BedrockAgentRuntimeClient,
  ValidationException,
} from '@aws-sdk/client-bedrock-agent-runtime';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestBedrockContext, withApiErrors } from '../bedrock-test-context.js';
import { createKnowledgeBasesRoutes } from './routes.js';

const runtimeMock = mockClient(BedrockAgentRuntimeClient);
const routes = withApiErrors(createKnowledgeBasesRoutes(createTestBedrockContext()));

const PATH = '/knowledge-bases/agentic-retrieve';
const KB_ID = 'KB12345678';
const MODEL_ARN = 'arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-pro-v1:0';
const URI = 's3://lc-docs/leave.txt';
const TEXT = 'Employees get 25 days of leave.';
const NOTICE = 'Notice \u{1F600}. ';
const QUESTION = {
  messages: [{ role: 'user', text: 'leave' }],
  knowledgeBases: [{ id: KB_ID }],
  generatesResponse: false,
};

function answerWith(...events: AgenticRetrieveStreamResponseOutput[]): void {
  runtimeMock.on(AgenticRetrieveStreamCommand).resolves({
    stream: (async function* () {
      yield* events;
    })(),
  });
}

function sentInput() {
  return runtimeMock.commandCalls(AgenticRetrieveStreamCommand)[0]?.args[0].input;
}

beforeEach(() => {
  runtimeMock.reset();
});

describe('POST /knowledge-bases/agentic-retrieve', () => {
  it('should answer the steps, the chunks and the response with its citations', async () => {
    // Arrange
    const start = [...NOTICE].length;
    answerWith(
      {
        traceEvent: {
          id: '1',
          timestamp: 1,
          attributes: {
            step: 'Planning',
            status: 'SUCCEEDED',
            message: 'Planned.',
            actions: [{ retrieve: { inputQuery: { text: 'leave' }, sourceRetrievers: [] } }],
          },
        },
      },
      {
        result: {
          results: [
            {
              content: { mimeType: 'text/plain', text: TEXT },
              metadata: { _document_id: URI },
              sourceRetriever: { identifier: KB_ID },
            },
          ],
          generatedResponse: {
            answer: NOTICE + TEXT,
            citations: [
              {
                startIndex: start,
                endIndex: start + TEXT.length,
                references: [{ resultIndex: 0 }],
              },
            ],
          },
        },
      },
    );

    // Act
    const { status, body } = await callRoute(routes, PATH, 'POST', {
      ...QUESTION,
      generatesResponse: true,
    });

    // Assert
    const chunk = {
      text: TEXT,
      source: URI,
      score: null,
      metadata: { _document_id: URI },
      knowledgeBaseId: KB_ID,
    };
    expect(status).toBe(200);
    expect(body).toEqual({
      answer: {
        steps: [{ step: 'Planning', status: 'SUCCEEDED', message: 'Planned.', queries: ['leave'] }],
        chunks: [chunk],
        response: { text: NOTICE + TEXT, citations: [{ text: TEXT, sources: [chunk] }] },
      },
    });
  });

  it('should send the conversation, the settings of each knowledge base and the model', async () => {
    answerWith();

    await callRoute(routes, PATH, 'POST', {
      messages: [
        { role: 'user', text: 'leave' },
        { role: 'assistant', text: '25 days' },
        { role: 'user', text: 'and travel?' },
      ],
      knowledgeBases: [
        {
          id: KB_ID,
          settings: {
            numberOfResults: 3,
            filter: { key: 'team', operator: 'equals', value: 'hr' },
          },
        },
        { id: 'KB87654321' },
      ],
      generatesResponse: false,
      modelArn: MODEL_ARN,
    });

    expect(sentInput()).toEqual({
      messages: [
        { role: 'user', content: { text: 'leave' } },
        { role: 'assistant', content: { text: '25 days' } },
        { role: 'user', content: { text: 'and travel?' } },
      ],
      retrievers: [
        {
          configuration: {
            knowledgeBase: {
              knowledgeBaseId: KB_ID,
              retrievalOverrides: {
                maxNumberOfResults: 3,
                filter: { equals: { key: 'team', value: 'hr' } },
              },
            },
          },
        },
        {
          configuration: {
            knowledgeBase: { knowledgeBaseId: 'KB87654321', retrievalOverrides: {} },
          },
        },
      ],
      agenticRetrieveConfiguration: {
        foundationModelType: 'CUSTOM',
        foundationModelConfiguration: {
          type: 'BEDROCK_FOUNDATION_MODEL',
          bedrockFoundationModelConfiguration: { modelConfiguration: { modelArn: MODEL_ARN } },
        },
      },
      generateResponse: false,
    });
  });

  it('should send back an earlier answer that is longer than a question may be', async () => {
    answerWith();
    const text = `${'a'.repeat(20_001)}\n`;
    const [question] = QUESTION.messages;

    const { status } = await callRoute(routes, PATH, 'POST', {
      ...QUESTION,
      messages: [question, { role: 'assistant', text }, question],
    });

    expect(status).toBe(200);
    expect(sentInput()?.messages?.[1]).toEqual({ role: 'assistant', content: { text } });
  });

  it('should let Bedrock choose the model when none is named', async () => {
    answerWith();

    const { body } = await callRoute(routes, PATH, 'POST', QUESTION);

    expect(sentInput()?.agenticRetrieveConfiguration).toEqual({ foundationModelType: 'MANAGED' });
    expect(body).toEqual({ answer: { steps: [], chunks: [], response: null } });
  });

  it.each([
    { ...QUESTION, messages: [{ role: 'assistant', text: 'hello' }] },
    { ...QUESTION, messages: [] },
    { ...QUESTION, messages: [{ role: 'user', text: 'a'.repeat(20_001) }] },
    { ...QUESTION, knowledgeBases: [] },
    { ...QUESTION, knowledgeBases: Array.from({ length: 6 }, (_, id) => ({ id: `KB${id}` })) },
  ])(
    'should refuse a request without a question or with too many knowledge bases',
    async (body) => {
      const { status } = await callRoute(routes, PATH, 'POST', body);

      expect(status).toBe(400);
      expect(runtimeMock.calls()).toHaveLength(0);
    },
  );

  it('should pass on why Bedrock refused a knowledge base', async () => {
    const message = `Knowledge Base with id ${KB_ID} is not supported for AgenticRetrieveStream`;
    runtimeMock
      .on(AgenticRetrieveStreamCommand)
      .rejects(new ValidationException({ message, $metadata: { httpStatusCode: 400 } }));

    const { status, body } = await callRoute(routes, PATH, 'POST', QUESTION);

    expect(status).toBe(400);
    expect(body).toEqual({ error: { code: 'ValidationException', message } });
  });
});
