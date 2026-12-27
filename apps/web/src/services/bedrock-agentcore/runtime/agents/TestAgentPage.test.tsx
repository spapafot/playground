import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  API,
  CODE,
  createDefaultEndpoint,
  createRuntime,
  IMAGE_URI,
  RUNTIME_ID,
} from '../runtime-test-data';

const INVOCATIONS = `${API.runtime(RUNTIME_ID)}/invocations`;
const ANSWER = {
  sessionId: 'answered-session',
  contentType: 'application/json',
  sizeInBytes: 18,
  text: '{"result":"Hi Bob","ticket":12345678901234567890}',
};

interface InvocationBody {
  endpoint: string;
  sessionId: string;
  payload: string;
}

function mockAgent(routes: Parameters<typeof mockApi>[0] = {}, runtime = {}) {
  return mockApi({
    [API.runtime(RUNTIME_ID)]: {
      body: { agentRuntime: createRuntime({ containerUri: null, code: CODE, ...runtime }) },
    },
    [API.endpoints(RUNTIME_ID)]: { body: { endpoints: [createDefaultEndpoint()] } },
    [`POST ${INVOCATIONS}`]: { body: { answer: ANSWER } },
    ...routes,
  });
}

async function renderTester() {
  renderApp(`/bedrock-agentcore/agents/${RUNTIME_ID}/test`);
  return screen.findByRole('textbox', { name: 'Payload' });
}

const endSession = () => screen.getByRole('button', { name: 'End session' });

describe('TestAgentPage', () => {
  it('should send the payload with the session and show what the agent answers', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAgent();
    const payload = await renderTester();

    // Act
    fireEvent.change(payload, { target: { value: '{"prompt":"Bob"}' } });
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByLabelText('Answer')).toHaveTextContent(
      '{ "result": "Hi Bob", "ticket": 12345678901234567890 }',
    );
    await user.click(screen.getByRole('button', { name: 'Send' }));

    // Assert
    const [first, second] = getRequestBodies(fetchMock, 'POST', INVOCATIONS) as InvocationBody[];
    expect(first).toMatchObject({ endpoint: 'DEFAULT', payload: '{"prompt":"Bob"}' });
    expect(first?.sessionId.length).toBeGreaterThanOrEqual(33);
    expect(second?.sessionId).toBe(first?.sessionId);
    expect(screen.getByRole('link', { name: 'View logs in CloudWatch' })).toHaveAttribute(
      'href',
      `/cloudwatch/log-groups/${encodeURIComponent(
        `/aws/bedrock-agentcore/runtimes/${RUNTIME_ID}-DEFAULT`,
      )}`,
    );
  });

  it('should show the error of an agent that the emulator cannot run', async () => {
    // Arrange
    const user = userEvent.setup();
    mockAgent(
      {
        [`POST ${INVOCATIONS}`]: {
          status: 400,
          body: errorBody('RuntimeClientError', 'this emulator starts no container'),
        },
      },
      { containerUri: IMAGE_URI, code: null },
    );
    await renderTester();
    expect(screen.getByText(/Agents from a container image/)).toBeVisible();

    // Act
    await user.click(screen.getByRole('button', { name: 'Send' }));

    // Assert
    expect(await screen.findByText('The agent did not answer')).toBeVisible();
    expect(screen.getByText('this emulator starts no container')).toBeVisible();
  });

  it('should stop waiting for the answer of a request that the user cancels', async () => {
    // Arrange
    const user = userEvent.setup();
    const signals: (AbortSignal | null | undefined)[] = [];
    const fetchMock = mockAgent();
    const answerOthers = fetchMock.getMockImplementation() as typeof fetch;
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (!url.endsWith('/invocations')) return answerOthers(url, init);
      signals.push(init?.signal);
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      });
    });
    await renderTester();
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    expect(cancel).toHaveAttribute('aria-disabled', 'true');

    // Act
    await user.click(screen.getByRole('button', { name: 'Send' }));
    const newSession = screen.getByRole('button', { name: 'New session' });
    expect(newSession).toHaveAttribute('aria-disabled', 'true');
    await user.click(cancel);

    // Assert
    expect(await screen.findByText('You canceled the request')).toBeVisible();
    expect(signals.map((signal) => signal?.aborted)).toEqual([true]);
    expect(screen.queryByText('The agent did not answer')).toBeNull();
    expect(endSession()).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled();
    expect(cancel).toHaveFocus();
  });

  it('should offer to end the session of code that failed, but not without a session', async () => {
    // Arrange
    const user = userEvent.setup();
    let code = 'InvalidSignatureException';
    mockAgent({
      [`POST ${INVOCATIONS}`]: () => ({ status: 400, body: errorBody(code, `Refused: ${code}`) }),
    });
    await renderTester();

    // Act and assert
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('Refused: InvalidSignatureException');
    expect(endSession()).toHaveAttribute('aria-disabled', 'true');
    code = 'RuntimeClientError';
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('Refused: RuntimeClientError');
    expect(endSession()).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('should say that an answer is empty', async () => {
    const user = userEvent.setup();
    mockAgent({
      [`POST ${INVOCATIONS}`]: { body: { answer: { ...ANSWER, sizeInBytes: 0, text: '' } } },
    });
    await renderTester();
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('The answer is empty.')).toBeVisible();
  });

  it('should send nothing while the payload is no JSON or the session ID is refused', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAgent();
    const payload = await renderTester();

    // Act
    fireEvent.change(payload, { target: { value: 'hello' } });
    fireEvent.change(screen.getByRole('textbox', { name: /^Session ID/ }), {
      target: { value: '<img src=x> of a session with 40 characters' },
    });
    await user.click(screen.getByRole('button', { name: 'Send' }));

    // Assert
    expect(screen.getAllByText(/^Invalid JSON/)[0]).toBeVisible();
    expect(screen.getByText(/^Enter 33 to 256 letters, numbers, hyphens/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', INVOCATIONS)).toHaveLength(0);
  });

  it('should end the session that was used and start a new one', async () => {
    // Arrange
    const user = userEvent.setup();
    const sessionId = 'support-session-0000000000000000000000';
    const session = `${API.runtime(RUNTIME_ID)}/sessions/${sessionId}?endpoint=DEFAULT`;
    mockAgent({ [`DELETE ${session}`]: { status: 204 } });
    await renderTester();
    const sessionInput = screen.getByRole('textbox', { name: /^Session ID/ });
    expect(endSession()).toHaveAttribute('aria-disabled', 'true');

    // Act
    fireEvent.change(sessionInput, { target: { value: sessionId } });
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByLabelText('Answer');
    await user.click(endSession());

    // Assert
    expect(await screen.findByText(`Session ${sessionId} ended.`)).toBeVisible();
    expect(sessionInput).not.toHaveValue(sessionId);
  });
});
