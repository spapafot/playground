import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  mockApi,
  type MockApiResponse,
  renderApp,
} from '../../../../test/test-utils';
import {
  API,
  createHarness,
  FORM_ROUTES,
  HARNESS_ID,
  HARNESS_NAME,
  harnessSummary,
  MODEL_ID,
} from '../harness-test-data';

const PLAYGROUND = '/bedrock-agentcore/harnesses/playground';
const HARNESS_ROUTE = { [API.harness]: { body: { harness: createHarness() } } };

describe('Playground', () => {
  it('should open the chat with the selected harness', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ ...HARNESS_ROUTE, [API.harnesses]: { body: { harnesses: [harnessSummary()] } } });
    renderApp(PLAYGROUND);
    expect(await screen.findByText('Welcome to Playground')).toBeVisible();
    expect(document.title).toBe('Playground | Amazon Bedrock AgentCore | us-east-1');
    expect(screen.getByRole('button', { name: 'Test Harness' })).toBeDisabled();

    // Act
    await user.click(screen.getByRole('button', { name: /Harness Select a Harness/ }));
    await user.click(
      await screen.findByRole('option', { name: new RegExp(`^${HARNESS_NAME} Last updated: `) }),
    );
    await user.click(screen.getByRole('button', { name: 'Test Harness' }));

    // Assert
    expect(await screen.findByRole('textbox', { name: 'Write a prompt' })).toBeVisible();
    expect(screen.getByText(/The emulator runs no language model/)).toBeVisible();
  });

  it('should answer a tool request in the same session', async () => {
    // Arrange
    const user = userEvent.setup();
    const usage = { inputTokens: 3, outputTokens: 7, totalTokens: 10, latencyMs: 12 };
    const toolUse = {
      type: 'TOOL_USE',
      toolUseId: 'use-1',
      name: 'weather',
      input: '{"a":1}',
      isDenied: false,
    };
    let requests = 0;
    const fetchMock = mockApi({
      ...HARNESS_ROUTE,
      [`POST ${API.invocations}`]: () => {
        requests += 1;
        const parts = requests === 1 ? [toolUse] : [{ type: 'TEXT', text: 'It is sunny.' }];
        return { body: { answer: { parts, stopReason: 'end_turn', ...usage } } };
      },
    });
    renderApp(`${PLAYGROUND}?harness=${HARNESS_ID}`);

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Write a prompt' }), 'Weather?');
    await user.click(screen.getByRole('button', { name: 'Send prompt' }));
    const result = await screen.findByRole('textbox', { name: /^Result of weather/ });
    expect(screen.getByLabelText('Input of weather')).toHaveTextContent('"a": 1');
    await waitFor(() => expect(result).toHaveFocus());
    await user.type(result, 'Sunny');
    await user.click(screen.getByRole('button', { name: 'Send result' }));

    // Assert
    expect(await screen.findByText('It is sunny.')).toBeVisible();
    expect(screen.getByText('Total: 10')).toBeVisible();
    expect(screen.getByText('Latency: 12ms')).toBeVisible();
    const [first, second] = getRequestBodies(fetchMock, 'POST', API.invocations) as {
      sessionId: string;
    }[];
    expect(first).toEqual({ sessionId: expect.any(String), text: 'Weather?' });
    expect(second).toEqual({
      sessionId: first?.sessionId,
      toolResults: [{ toolUseId: 'use-1', text: 'Sunny' }],
    });
    expect(screen.getByRole('textbox', { name: 'Write a prompt' })).toHaveValue('');
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Write a prompt' })).toHaveFocus(),
    );
  });

  it('should show what the hooks decided and ask for no result of a denied tool', async () => {
    // Arrange
    const user = userEvent.setup();
    const allowed = { event: 'BEFORE_INVOCATION', decision: 'allow', reason: null };
    const denied = { event: 'BEFORE_TOOL_CALL', decision: 'deny', reason: 'Not today' };
    const toolUse = { toolUseId: 'use-1', name: 'weather', input: '{}', isDenied: true };
    const parts = [
      { type: 'HOOK', name: 'guard', ...allowed },
      { type: 'TOOL_USE', ...toolUse },
      { type: 'HOOK', name: 'ask', ...denied },
      { type: 'TEXT', text: 'No tool then.' },
    ];
    mockApi({
      ...HARNESS_ROUTE,
      [`POST ${API.invocations}`]: {
        body: { answer: { parts, stopReason: 'end_turn', inputTokens: 1, outputTokens: 2 } },
      },
    });
    renderApp(`${PLAYGROUND}?harness=${HARNESS_ID}`);

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Write a prompt' }), 'Weather?');
    await user.click(screen.getByRole('button', { name: 'Send prompt' }));

    // Assert
    expect(await screen.findByText('No tool then.')).toBeVisible();
    expect(screen.getByText('Hook guard (Before an invocation): allowed')).toBeVisible();
    expect(screen.getByText('Hook ask (Before a tool call): denied - Not today')).toBeVisible();
    expect(screen.queryByRole('textbox', { name: /^Result of weather/ })).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Write a prompt' })).toBeVisible();
  });

  it('should put the focus into the message field after an answer in words', async () => {
    // Arrange
    const user = userEvent.setup();
    const parts = [{ type: 'TEXT', text: 'Hello to you.' }];
    mockApi({
      ...HARNESS_ROUTE,
      [`POST ${API.invocations}`]: {
        body: { answer: { parts, stopReason: 'end_turn', inputTokens: 1, outputTokens: 2 } },
      },
    });
    renderApp(`${PLAYGROUND}?harness=${HARNESS_ID}`);
    const message = await screen.findByRole('textbox', { name: 'Write a prompt' });
    await user.type(message, 'Hello');

    // Act
    await user.click(screen.getByRole('button', { name: 'Send prompt' }));

    // Assert: the send button stays, but the empty field disables it
    expect(await screen.findByText('Hello to you.')).toBeVisible();
    await waitFor(() => expect(message).toHaveFocus());
  });

  it('should keep the message when the harness cannot answer', async () => {
    const user = userEvent.setup();
    mockApi({
      ...HARNESS_ROUTE,
      [`POST ${API.invocations}`]: {
        status: 400,
        body: errorBody('ValidationException', 'No model is configured for this harness.'),
      },
    });
    renderApp(`${PLAYGROUND}?harness=${HARNESS_ID}`);
    const message = await screen.findByRole('textbox', { name: 'Write a prompt' });
    await user.type(message, 'Hello');
    await user.click(screen.getByRole('button', { name: 'Send prompt' }));
    expect(await screen.findByText('No model is configured for this harness.')).toBeVisible();
    expect(message).toHaveValue('Hello');
  });

  describe('with an answer in words', () => {
    const SESSION_API = (sessionId: string) => `${API.harness}/sessions/${sessionId}`;
    const OWN_SESSION_ID = 'my-own-session-0123456789-0123456789';
    const answer = {
      parts: [{ type: 'TEXT', text: 'Hello to you.' }],
      stopReason: 'end_turn',
      inputTokens: 1,
      outputTokens: 2,
      totalTokens: 3,
      latencyMs: 4,
    };

    function openChat(extra: Record<string, MockApiResponse> = {}) {
      const fetchMock = mockApi({
        ...FORM_ROUTES,
        ...HARNESS_ROUTE,
        [API.harnesses]: { body: { harnesses: [harnessSummary()] } },
        [`POST ${API.invocations}`]: { body: { answer } },
        ...extra,
      });
      renderApp(`${PLAYGROUND}?harness=${HARNESS_ID}`);
      return fetchMock;
    }

    async function sendPrompt(user: UserEvent, text: string): Promise<void> {
      await user.type(await screen.findByRole('textbox', { name: 'Write a prompt' }), text);
      await user.keyboard('{Enter}');
    }

    function sentBodies(fetchMock: ReturnType<typeof mockApi>) {
      return getRequestBodies(fetchMock, 'POST', API.invocations) as Record<string, unknown>[];
    }

    it('should send only the configs that differ from the harness', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = openChat();
      await screen.findByRole('textbox', { name: 'Write a prompt' });
      const page = within(screen.getByRole('main'));

      // Act
      await user.clear(screen.getByRole('textbox', { name: 'System prompt' }));
      await user.click(page.getByRole('button', { name: 'Tools' }));
      await user.click(screen.getByRole('button', { name: 'Remove Browser' }));
      await user.click(screen.getByRole('button', { name: 'Parameters' }));
      await user.type(screen.getByRole('spinbutton', { name: 'Temperature' }), '0.5');
      await user.click(screen.getByRole('button', { name: 'Add parameter' }));
      await user.type(screen.getByRole('textbox', { name: /^Name/ }), 'top_k');
      await user.type(screen.getByRole('textbox', { name: /^Value/ }), '5');
      await user.click(screen.getByRole('button', { name: 'Invocation limits' }));
      const iterations = screen.getByRole('textbox', { name: 'Max iterations' });
      await user.clear(iterations);
      await user.type(iterations, '5');
      await sendPrompt(user, 'Hello');
      await screen.findByText('Hello to you.');

      // Assert
      expect(sentBodies(fetchMock)[0]).toEqual({
        sessionId: expect.any(String),
        text: 'Hello',
        overrides: {
          model: { modelId: MODEL_ID, temperature: 0.5, additionalParams: { top_k: 5 } },
          systemPrompt: '',
          tools: { add: [], remove: ['agentcore_browser:'] },
          maxIterations: 5,
        },
      });
    });

    it('should show what is wrong in the configs instead of sending', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = openChat();
      await user.click(await screen.findByRole('button', { name: 'Parameters' }));
      await user.type(screen.getByRole('spinbutton', { name: 'Top P' }), '2');
      await user.click(screen.getByRole('button', { name: 'Parameters' }));

      // Act
      await sendPrompt(user, 'Hello');

      // Assert
      expect(await screen.findByText('Enter a number from 0 to 1.')).toBeVisible();
      expect(sentBodies(fetchMock)).toHaveLength(0);
    });

    it('should go on with a session whose ID was entered', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = openChat();
      const sessionId = await screen.findByRole('searchbox', { name: 'Session ID' });

      // Act
      await user.type(sessionId, 'short');
      await sendPrompt(user, 'Hello');
      const error = await screen.findByText('Use 33 to 100 characters.');
      const sentWithShortId = sentBodies(fetchMock).length;
      await user.clear(sessionId);
      await user.type(sessionId, OWN_SESSION_ID);
      await user.type(screen.getByRole('textbox', { name: 'Write a prompt' }), '{Enter}');
      await screen.findByText('Hello to you.');

      // Assert
      expect(error).not.toBeInTheDocument();
      expect(sentWithShortId).toBe(0);
      expect(sentBodies(fetchMock)).toEqual([{ sessionId: OWN_SESSION_ID, text: 'Hello' }]);
    });

    it.each([
      ['keep', /^Keep current session active.*Additional usage costs will apply/, 0],
      ['stop', /^Stop current session.*No further usage costs/, 1],
    ])('should %s the session when a new one starts', async (_name, menuItem, stopCount) => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = openChat({
        [`DELETE ${SESSION_API(OWN_SESSION_ID)}`]: { status: 204 },
      });
      const sessionId = await screen.findByRole('searchbox', { name: 'Session ID' });
      await user.type(sessionId, OWN_SESSION_ID);
      await sendPrompt(user, 'Hello');
      await screen.findByText('Hello to you.');

      // Act
      await user.click(screen.getByRole('button', { name: 'New session' }));
      await user.click(await screen.findByRole('menuitem', { name: menuItem }));

      // Assert
      await waitFor(() => expect(screen.queryByText('Hello to you.')).not.toBeInTheDocument());
      expect(sessionId).toHaveValue('');
      const stops = fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE');
      expect(stops).toHaveLength(stopCount);
    });

    it('should bring back earlier prompts with the arrow keys and clear with Escape', async () => {
      // Arrange
      const user = userEvent.setup();
      openChat();
      await sendPrompt(user, 'First');
      await waitFor(() => expect(screen.getAllByText('Hello to you.')).toHaveLength(1));
      await sendPrompt(user, 'Second');
      await waitFor(() => expect(screen.getAllByText('Hello to you.')).toHaveLength(2));
      const input = screen.getByRole('textbox', { name: 'Write a prompt' });
      await user.click(input);

      // Act and assert
      await user.keyboard('{ArrowUp}{ArrowUp}');
      expect(input).toHaveValue('First');
      await user.keyboard('{ArrowDown}');
      expect(input).toHaveValue('Second');
      await user.keyboard('{Escape}');
      expect(input).toHaveValue('');
    });

    it('should add a tool of a chosen type to the chat', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = openChat();
      await screen.findByRole('textbox', { name: 'Write a prompt' });
      const page = within(screen.getByRole('main'));

      // Act
      await user.click(page.getByRole('button', { name: 'Tools' }));
      await user.click(screen.getByRole('button', { name: 'Add tool' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Add tool' }));
      expect(dialog.getByRole('button', { name: 'Add' })).toBeDisabled();
      await user.click(dialog.getByRole('button', { name: /^Select tool type/ }));
      await user.click(await screen.findByRole('option', { name: 'Code interpreter tool' }));
      await user.click(dialog.getByRole('button', { name: /^Code interpreter tool/ }));
      await user.click(await screen.findByRole('option', { name: /AWS built-in/ }));
      await user.click(dialog.getByRole('button', { name: 'Add' }));
      await sendPrompt(user, 'Hello');
      await screen.findByText('Hello to you.');

      // Assert
      expect(sentBodies(fetchMock)[0]).toMatchObject({
        overrides: { tools: { add: [{ type: 'agentcore_code_interpreter' }], remove: [] } },
      });
    });

    it('should show the day and the time of the messages', async () => {
      const user = userEvent.setup();
      openChat();
      await sendPrompt(user, 'Hello');
      await screen.findByText('Hello to you.');
      expect(screen.getByText(/^[A-Z][a-z]+day, [A-Z][a-z]+ \d+, \d{4}$/)).toBeVisible();
      expect(screen.getAllByText(/^\d{2}:\d{2}:\d{2} /)).toHaveLength(2);
      expect(screen.getByRole('img', { name: 'You' })).toBeVisible();
      expect(screen.getByRole('button', { name: 'Copy answer' })).toBeVisible();
    });

    it('should close the configs and show them again', async () => {
      // Arrange
      const user = userEvent.setup();
      openChat();

      // Act
      await user.click(await screen.findByRole('button', { name: 'Close configs' }));
      await user.click(screen.getByRole('button', { name: 'More actions' }));

      // Assert
      const show = await screen.findByRole('menuitem', { name: 'Show configs' });
      await user.click(show);
      await user.click(screen.getByRole('button', { name: 'More actions' }));
      expect(await screen.findByRole('menuitem', { name: 'Hide configs' })).toBeVisible();
    });
  });
});
