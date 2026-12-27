import {
  BedrockAgentCoreClient,
  type CodeInterpreterResult,
  ConflictException,
  GetCodeInterpreterSessionCommand,
  InvokeCodeInterpreterCommand,
  type InvokeCodeInterpreterCommandOutput,
  ListBrowserSessionsCommand,
  ListCodeInterpreterSessionsCommand,
  StartBrowserSessionCommand,
  StopBrowserSessionCommand,
} from '@aws-sdk/client-bedrock-agentcore';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestAgentCoreContext, withApiErrors } from '../agentcore-test-context.js';
import { createToolSessionsRoutes } from './routes.js';

const dataMock = mockClient(BedrockAgentCoreClient);
const routes = withApiErrors(createToolSessionsRoutes(createTestAgentCoreContext()));

const BROWSER_SESSIONS = '/browsers/aws.browser.v1/sessions';
const CODE_SESSIONS = '/code-interpreters/aws.codeinterpreter.v1/sessions';
const CREATED_AT = new Date('2026-12-20T10:00:00Z');

function answerWith(result: CodeInterpreterResult): void {
  async function* stream() {
    yield { result };
  }
  dataMock
    .on(InvokeCodeInterpreterCommand)
    .resolves({ stream: stream() } as unknown as InvokeCodeInterpreterCommandOutput);
}

beforeEach(() => {
  dataMock.reset();
});

describe('tool sessions', () => {
  it('should list the running and the stopped sessions of a browser', async () => {
    const session = { browserIdentifier: 'aws.browser.v1', createdAt: CREATED_AT };
    dataMock
      .on(ListBrowserSessionsCommand)
      .resolvesOnce({
        items: [{ ...session, sessionId: 's2', name: 'shop', status: 'READY' }],
        nextToken: 'next',
      })
      .resolvesOnce({ items: [{ ...session, sessionId: 's1', status: 'TERMINATED' }] });
    const { body } = await callRoute(routes, BROWSER_SESSIONS);
    const dates = { createdAt: CREATED_AT.toISOString(), lastUpdatedAt: null };
    expect(body).toEqual({
      sessions: [
        { id: 's2', name: 'shop', status: 'READY', ...dates },
        { id: 's1', name: null, status: 'TERMINATED', ...dates },
      ],
    });
  });

  it('should start and stop a session of a browser', async () => {
    dataMock.on(StartBrowserSessionCommand).resolves({ sessionId: 's1' });
    dataMock.on(StopBrowserSessionCommand).resolves({});
    const started = await callRoute(routes, BROWSER_SESSIONS, 'POST', { timeoutSeconds: 3600 });
    const stopped = await callRoute(routes, `${BROWSER_SESSIONS}/s1/stop`, 'POST');
    expect(started).toEqual({ status: 201, body: { session: { id: 's1' } } });
    expect(stopped.status).toBe(204);
    expect(dataMock.commandCalls(StartBrowserSessionCommand)[0]?.args[0].input).toEqual({
      browserIdentifier: 'aws.browser.v1',
      name: undefined,
      sessionTimeoutSeconds: 3600,
    });
  });

  it('should answer 409 for a session that is already stopped', async () => {
    dataMock.on(StopBrowserSessionCommand).rejects(
      new ConflictException({
        message: 'Session already terminated',
        $metadata: { httpStatusCode: 409 },
      }),
    );
    expect((await callRoute(routes, `${BROWSER_SESSIONS}/s1/stop`, 'POST')).status).toBe(409);
  });

  it('should refuse a timeout above eight hours', async () => {
    const { status } = await callRoute(routes, CODE_SESSIONS, 'POST', { timeoutSeconds: 28_801 });
    expect(status).toBe(400);
  });

  it('should read the sessions of a code interpreter', async () => {
    const session = {
      codeInterpreterIdentifier: 'aws.codeinterpreter.v1',
      sessionId: 's1',
      status: 'READY' as const,
      createdAt: CREATED_AT,
    };
    dataMock.on(ListCodeInterpreterSessionsCommand).resolves({ items: [session] });
    dataMock
      .on(GetCodeInterpreterSessionCommand)
      .resolves({ ...session, sessionTimeoutSeconds: 900 });
    const dto = {
      id: 's1',
      name: null,
      status: 'READY',
      createdAt: CREATED_AT.toISOString(),
      lastUpdatedAt: null,
    };
    expect((await callRoute(routes, CODE_SESSIONS)).body).toEqual({ sessions: [dto] });
    expect((await callRoute(routes, `${CODE_SESSIONS}/s1`)).body).toEqual({
      session: { ...dto, timeoutSeconds: 900 },
    });
  });

  it('should run Python code and answer what it printed', async () => {
    answerWith({
      content: [{ type: 'text', text: '42\n' }],
      structuredContent: { stdout: '42\n', stderr: '', exitCode: 0, executionTime: 12.5 },
      isError: false,
    });
    const { body } = await callRoute(routes, `${CODE_SESSIONS}/s1/invocations`, 'POST', {
      language: 'PYTHON',
      code: 'print(42)',
    });
    expect(body).toEqual({
      result: { output: '42\n', errorOutput: '', exitCode: 0, durationMs: 12.5, isError: false },
    });
    expect(dataMock.commandCalls(InvokeCodeInterpreterCommand)[0]?.args[0].input).toEqual({
      codeInterpreterIdentifier: 'aws.codeinterpreter.v1',
      sessionId: 's1',
      name: 'executeCode',
      arguments: { code: 'print(42)', language: 'python' },
    });
  });

  it('should run a shell command and answer why code was not run', async () => {
    answerWith({ content: [{ type: 'text', text: 'No engine.' }], isError: true });
    const { body } = await callRoute(routes, `${CODE_SESSIONS}/s1/invocations`, 'POST', {
      language: 'SHELL',
      code: 'ls',
    });
    expect(body).toEqual({
      result: {
        output: '',
        errorOutput: 'No engine.',
        exitCode: null,
        durationMs: null,
        isError: true,
      },
    });
    expect(dataMock.commandCalls(InvokeCodeInterpreterCommand)[0]?.args[0].input).toMatchObject({
      name: 'executeCommand',
      arguments: { command: 'ls' },
    });
  });
});
