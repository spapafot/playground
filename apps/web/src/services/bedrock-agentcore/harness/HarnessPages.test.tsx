import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { SERVICE_ROLES } from '../tools/tools-test-data';
import {
  API,
  createHarness,
  FORM_ROUTES,
  HARNESS_ID,
  HARNESS_NAME,
  harnessSummary,
  MODEL_ID,
} from './harness-test-data';

const DETAILS = `/bedrock-agentcore/harnesses/${HARNESS_ID}`;
const PLAYGROUND = '/bedrock-agentcore/harnesses/playground';
const HARNESS_ROUTE = { [API.harness]: { body: { harness: createHarness() } } };

describe('harness pages', () => {
  describe('list', () => {
    it('should list the harnesses beside the agents and delete one with its memory', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      const deletePath = `${API.harness}?withManagedMemory=true`;
      const fetchMock = mockApi({
        '/api/bedrock-agentcore/agent-runtimes': { body: { agentRuntimes: [] } },
        [API.harnesses]: () => ({ body: { harnesses: isDeleted ? [] : [harnessSummary()] } }),
        [`DELETE ${deletePath}`]: () => {
          isDeleted = true;
          return { status: 204 };
        },
      });
      renderApp('/bedrock-agentcore/agents');
      const table = await screen.findByRole('table', { name: 'Harnesses' });
      expect(within(table).getByRole('link', { name: HARNESS_NAME })).toHaveAttribute(
        'href',
        DETAILS,
      );
      expect(screen.getByText('You deployed no agents.')).toBeVisible();

      // Act
      await user.click(screen.getByRole('radio', { name: `Select ${HARNESS_NAME}` }));
      await user.click(screen.getByRole('button', { name: 'Delete harness' }));
      const dialog = await screen.findByRole('dialog', { name: `Delete ${HARNESS_NAME}?` });
      await user.click(within(dialog).getByRole('checkbox', { name: /Also delete the managed/ }));
      await user.type(within(dialog).getByRole('textbox'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText(`Harness ${HARNESS_NAME} deleted.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'DELETE', deletePath)).toHaveLength(1);
      expect(await screen.findByText("You don't have any agents yet")).toBeVisible();
    });
  });

  describe('details', () => {
    it('should show the agent loop and the tools', async () => {
      mockApi(HARNESS_ROUTE);
      renderApp(DETAILS);
      expect(await screen.findByRole('heading', { level: 1, name: HARNESS_NAME })).toBeVisible();
      expect(screen.getByText(MODEL_ID)).toBeVisible();
      expect(screen.getByText('Managed memory (harness_support-abcdefghij)')).toBeVisible();
      const tools = screen.getByRole('table', { name: 'Tools' });
      expect(
        within(tools).getByRole('row', { name: /browser Browser AWS built-in/ }),
      ).toBeVisible();
      expect(within(tools).getByRole('row', { name: /weather Inline function -/ })).toBeVisible();
    });

    it('should say when the harness does not exist', async () => {
      mockApi({
        [API.harness]: { status: 404, body: errorBody('ResourceNotFoundException', 'gone') },
      });
      renderApp(DETAILS);
      expect(await screen.findByText('Harness not found')).toBeVisible();
    });
  });

  describe('create', () => {
    it('should create a harness with a chosen model and tools', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...FORM_ROUTES,
        ...HARNESS_ROUTE,
        [`POST ${API.harnesses}`]: { status: 201, body: { harness: createHarness() } },
      });
      renderApp('/bedrock-agentcore/harnesses/create');
      await user.type(await screen.findByPlaceholderText('Enter harness name'), HARNESS_NAME);
      await user.click(screen.getByPlaceholderText('Choose or enter a model ID'));
      expect(await screen.findByRole('option', { name: /Nova Micro/ })).toBeVisible();
      expect(screen.queryByRole('option', { name: /Titan Image/ })).toBeNull();
      await user.click(screen.getByRole('option', { name: /Nova Micro/ }));
      await user.type(screen.getByPlaceholderText('Enter system prompt'), 'You help.');
      await user.click(screen.getByRole('button', { name: /^Tools/ }));
      await user.click(await screen.findByRole('option', { name: /Browser.*AWS built-in/ }));
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('radio', { name: /^No memory/ }));
      await user.click(screen.getByRole('radio', { name: 'Use an existing service role' }));
      await user.click(await screen.findByRole('button', { name: /Service role/ }));
      await user.click(await screen.findByRole('option', { name: /lc-agentcore-tools-role/ }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Create harness' }));

      // Assert
      expect(await screen.findByText(`Harness ${HARNESS_NAME} created.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.harnesses)).toEqual([
        {
          name: HARNESS_NAME,
          roleArn: SERVICE_ROLES.roles[0]?.arn,
          modelId: MODEL_ID,
          systemPrompt: 'You help.',
          tools: [{ type: 'agentcore_browser' }],
          memory: { type: 'DISABLED' },
          maxIterations: 75,
          timeoutSeconds: 3600,
        },
      ]);
    });

    it('should name the missing fields and send nothing', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi(FORM_ROUTES);
      renderApp('/bedrock-agentcore/harnesses/create');
      await user.click(await screen.findByRole('button', { name: 'Create harness' }));
      expect(screen.getByText('Enter a harness name.')).toBeVisible();
      expect(screen.getByText('Choose or enter a model.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.harnesses)).toHaveLength(0);
    });
  });

  describe('edit', () => {
    it('should send only the changed limit', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...FORM_ROUTES,
        ...HARNESS_ROUTE,
        [`PATCH ${API.harness}`]: { body: { harness: createHarness() } },
      });
      renderApp(`${DETAILS}/edit`);

      // Act
      const iterations = await screen.findByRole('textbox', { name: 'Maximum iterations' });
      fireEvent.change(iterations, { target: { value: '5' } });
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText(`Harness ${HARNESS_NAME} updated.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', API.harness)).toEqual([{ maxIterations: 5 }]);
    });

    it('should send nothing when nothing was changed', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi({ ...FORM_ROUTES, ...HARNESS_ROUTE });
      renderApp(`${DETAILS}/edit`);
      await user.click(await screen.findByRole('button', { name: 'Save changes' }));
      expect(await screen.findByRole('button', { name: 'Test Harness' })).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', API.harness)).toHaveLength(0);
    });

    it('should keep the typed prompt when it changed elsewhere and save it then', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...FORM_ROUTES,
        ...changedElsewhere({
          read: API.harness,
          save: `PATCH ${API.harness}`,
          before: { harness: createHarness() },
          after: { harness: createHarness({ systemPrompt: 'Theirs' }) },
          saved: { status: 200, body: { harness: createHarness() } },
        }),
      });
      renderApp(`${DETAILS}/edit`);
      const prompt = await screen.findByPlaceholderText('Enter system prompt');

      // Act
      fireEvent.change(prompt, { target: { value: 'Mine' } });
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      expect(
        await screen.findByText('The harness changed since you opened this page'),
      ).toBeVisible();
      expect(prompt).toHaveValue('Mine');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText(`Harness ${HARNESS_NAME} updated.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', API.harness)).toEqual([
        { systemPrompt: 'Mine', loaded: { systemPrompt: 'You help.' } },
        { systemPrompt: 'Mine', loaded: { systemPrompt: 'Theirs' } },
      ]);
    });
  });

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
      await user.click(await screen.findByRole('option', { name: HARNESS_NAME }));
      await user.click(screen.getByRole('button', { name: 'Test Harness' }));

      // Assert
      expect(await screen.findByRole('textbox', { name: 'Message' })).toBeVisible();
      expect(screen.getByText(/The emulator runs no language model/)).toBeVisible();
    });

    it('should answer a tool request in the same session', async () => {
      // Arrange
      const user = userEvent.setup();
      const usage = { inputTokens: 3, outputTokens: 7 };
      const toolUse = { type: 'TOOL_USE', toolUseId: 'use-1', name: 'weather', input: '{"a":1}' };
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
      await user.type(await screen.findByRole('textbox', { name: 'Message' }), 'Weather?');
      await user.click(screen.getByRole('button', { name: 'Send message' }));
      const result = await screen.findByRole('textbox', { name: /^Result of weather/ });
      expect(screen.getByLabelText('Input of weather')).toHaveTextContent('"a": 1');
      await user.type(result, 'Sunny');
      await user.click(screen.getByRole('button', { name: 'Send result' }));

      // Assert
      expect(await screen.findByText('It is sunny.')).toBeVisible();
      const [first, second] = getRequestBodies(fetchMock, 'POST', API.invocations) as {
        sessionId: string;
      }[];
      expect(first).toEqual({ sessionId: expect.any(String), text: 'Weather?' });
      expect(second).toEqual({
        sessionId: first?.sessionId,
        toolResults: [{ toolUseId: 'use-1', text: 'Sunny' }],
      });
      expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue('');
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
      const message = await screen.findByRole('textbox', { name: 'Message' });
      await user.type(message, 'Hello');
      await user.click(screen.getByRole('button', { name: 'Send message' }));
      expect(await screen.findByText('No model is configured for this harness.')).toBeVisible();
      expect(message).toHaveValue('Hello');
    });
  });
});
