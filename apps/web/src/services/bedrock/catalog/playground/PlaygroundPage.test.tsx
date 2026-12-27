import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, renderApp } from '../../../../test/test-utils';
import { CLICK_PAUSE_MS } from '../../components/use-click-pause';
import type { ConverseRequest } from '../catalog-types';
import { EMPTY_CHAT_HINT } from './ChatTranscript';
import { EMULATOR_REPLY, mockPlayground, REPLY_END } from './converse-stream-mock';

const PLAYGROUND_PATH = '/bedrock/playground';
const PROMPT_NAME = /Write a prompt/;
const CLAUDE = 'anthropic.claude-sonnet-4-5-20250929-v1:0';
const NOVA = 'us.amazon.nova-micro-v1:0';

function playgroundWith(modelId: string): string {
  return `${PLAYGROUND_PATH}?modelId=${encodeURIComponent(modelId)}`;
}

/** Stop takes the place of Run, and takes no click until a double click on Run is over. */
async function clickStop(user: UserEvent): Promise<void> {
  await act(() => new Promise((resolve) => setTimeout(resolve, CLICK_PAUSE_MS)));
  await user.click(screen.getByRole('button', { name: 'Stop' }));
}

describe('PlaygroundPage', () => {
  it('should ask for a model first and offer only models with text output', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPlayground();
    renderApp(PLAYGROUND_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Select model' }));
    await user.click(await screen.findByRole('option', { name: 'Amazon' }));

    // Assert
    expect(
      screen.getByRole('heading', { name: 'Select a model to get started' }),
    ).toBeInTheDocument();
    expect(screen.getByText('No model runs in the emulator')).toBeInTheDocument();
    expect(
      screen.getByText(/The emulator estimates the token counts in the same way for every model\./),
    ).toBeInTheDocument();
    const models = screen.getByRole('listbox', { name: '2. Models' });
    expect(within(models).getByRole('option', { name: /Nova Micro/ })).toBeInTheDocument();
    expect(within(models).queryByRole('option', { name: /Titan/ })).not.toBeInTheDocument();
  });

  it('should send the prompt with the settings and show the reply with its metrics', async () => {
    // Arrange
    const user = userEvent.setup();
    const replies = mockPlayground();
    renderApp(PLAYGROUND_PATH);
    await user.click(await screen.findByRole('button', { name: 'Select model' }));
    await user.click(await screen.findByRole('option', { name: 'Anthropic' }));
    await user.click(screen.getByRole('option', { name: /Claude Sonnet 4\.5/ }));
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Open configurations' }));
    await user.type(screen.getByRole('textbox', { name: 'System prompts' }), 'You are terse.');
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Maximum length' }), {
      target: { value: '64' },
    });
    await user.type(screen.getByRole('textbox', { name: PROMPT_NAME }), 'Hello there');
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    expect(await screen.findByText(EMULATOR_REPLY)).toBeInTheDocument();
    expect(screen.getByText('end_turn')).toBeInTheDocument();
    // Once in the reply and once in the Latency reading above the chat
    expect(screen.getAllByText('4 ms')).toHaveLength(2);
    expect(replies.map(({ request }) => request)).toEqual([
      {
        modelId: CLAUDE,
        system: 'You are terse.',
        messages: [{ role: 'user', text: 'Hello there' }],
        inferenceConfig: { temperature: 0.7, topP: 0.9, maxTokens: 64, stopSequences: [] },
      },
    ]);
    expect(screen.getByRole('textbox', { name: PROMPT_NAME })).toHaveValue('');
  });

  it('should preselect the model of a ?modelId= link and send the whole conversation', async () => {
    // Arrange
    const user = userEvent.setup();
    const replies = mockPlayground();
    renderApp(playgroundWith(NOVA));
    const prompt = await screen.findByRole('textbox', { name: PROMPT_NAME });

    // Act
    await user.type(prompt, 'Hello there{Enter}');
    await screen.findByText(EMULATOR_REPLY);
    await user.type(prompt, 'Tell me more{Enter}');
    await screen.findAllByText(EMULATOR_REPLY);

    // Assert
    expect(screen.getByRole('heading', { level: 2, name: 'Nova Micro' })).toBeInTheDocument();
    expect(replies).toHaveLength(2);
    expect(replies[1]?.request).toMatchObject({
      modelId: NOVA,
      messages: [
        { role: 'user', text: 'Hello there' },
        { role: 'assistant', text: EMULATOR_REPLY },
        { role: 'user', text: 'Tell me more' },
      ],
    });
  });

  it('should add stop sequences to the request', async () => {
    // Arrange
    const user = userEvent.setup();
    const replies = mockPlayground(() => [
      { type: 'text', text: 'No language model runs in this emulator' },
      { ...REPLY_END, stopReason: 'stop_sequence' },
    ]);
    renderApp(playgroundWith(CLAUDE));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Open configurations' }));
    await user.type(screen.getByRole('textbox', { name: 'Stop sequence' }), 'emulator');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    await user.type(screen.getByRole('textbox', { name: PROMPT_NAME }), 'Hello');
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    expect(await screen.findByText('stop_sequence')).toBeInTheDocument();
    expect(replies[0]?.request).toMatchObject({
      inferenceConfig: { stopSequences: ['emulator'] },
    });
  });

  it('should refuse to run with a temperature outside 0 to 1', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPlayground();
    renderApp(playgroundWith(CLAUDE));
    await user.type(await screen.findByRole('textbox', { name: PROMPT_NAME }), 'Hello');
    await user.click(screen.getByRole('button', { name: 'Open configurations' }));

    // Act
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Temperature' }), {
      target: { value: '1.5' },
    });

    // Assert
    expect(screen.getAllByText('Enter a number from 0 to 1.')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
  });

  it('should keep a refused prompt in the chat with the error, and offer it again', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPlayground(() => ({
      status: 400,
      body: errorBody(
        'ValidationException',
        'The model cohere.command-light-text-v14 does not support the Converse API.',
      ),
    }));
    renderApp(playgroundWith('cohere.command-light-text-v14'));

    // Act
    await user.type(await screen.findByRole('textbox', { name: PROMPT_NAME }), 'Hello');
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    expect(await screen.findByText('Failed to run the prompt')).toBeInTheDocument();
    expect(screen.getByText(/does not support the Converse API/)).toBeInTheDocument();
    const chat = screen.getByRole('region', { name: /^Chat with/ });
    expect(within(chat).getByText('Hello')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: PROMPT_NAME })).toHaveValue('Hello');
    expect(screen.getByRole('button', { name: 'Clear' })).toBeEnabled();
  });

  it('should clear the chat', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPlayground();
    renderApp(playgroundWith(CLAUDE));
    await user.type(await screen.findByRole('textbox', { name: PROMPT_NAME }), 'Hello{Enter}');
    await screen.findByText(EMULATOR_REPLY);

    // Act
    await user.click(screen.getByRole('button', { name: 'Clear' }));

    // Assert
    expect(screen.queryByText(EMULATOR_REPLY)).not.toBeInTheDocument();
    expect(screen.getByText(EMPTY_CHAT_HINT)).toBeInTheDocument();
  });

  it('should show the empty chat with no readings until the first reply', async () => {
    // Arrange
    mockPlayground();

    // Act
    renderApp(playgroundWith(CLAUDE));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Claude Sonnet 4.5' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Playground' })).toBeInTheDocument();
    expect(screen.getByText(EMPTY_CHAT_HINT)).toBeInTheDocument();
    expect(screen.getAllByText('---')).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Copy playground chat/text' })).toBeDisabled();
    expect(screen.queryByRole('heading', { name: 'Configurations' })).not.toBeInTheDocument();
  });

  it('should change the model from the configurations panel', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPlayground();
    renderApp(playgroundWith(CLAUDE));
    await user.click(await screen.findByRole('button', { name: 'Open configurations' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Change' }));
    await user.click(await screen.findByRole('option', { name: 'Amazon' }));
    await user.click(screen.getByRole('option', { name: /Nova Micro/ }));
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Nova Micro' }),
    ).toBeInTheDocument();
    expect(screen.getByText('amazon.nova-micro-v1:0')).toBeInTheDocument();
  });

  it('should warn about a ?modelId= that is not a text model', async () => {
    // Arrange
    mockPlayground();

    // Act
    renderApp(playgroundWith('amazon.titan-embed-text-v2:0'));

    // Assert
    expect(await screen.findByText('Model not available')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Select model' })).toBeInTheDocument();
  });

  describe('while a reply arrives', () => {
    async function runOpenPrompt() {
      const user = userEvent.setup();
      const replies = mockPlayground(() => 'open');
      const page = renderApp(playgroundWith(CLAUDE));
      await user.type(await screen.findByRole('textbox', { name: PROMPT_NAME }), 'Hello{Enter}');
      const [reply] = replies;
      if (!reply) throw new Error('The page sent no prompt.');
      return { user, page, reply, replies };
    }

    it('should show each piece of the text as plain text when it comes', async () => {
      // Arrange
      const { reply } = await runOpenPrompt();

      // Act
      reply.send({ type: 'text', text: 'No <b>language' });
      await screen.findByText('No <b>language');
      reply.send({ type: 'text', text: '</b> model' });

      // Assert
      expect(await screen.findByText('No <b>language</b> model')).toBeInTheDocument();
      expect(screen.getByText('Generating response')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Run' })).not.toBeInTheDocument();
    });

    it('should close the connection on Stop and keep the text that had arrived', async () => {
      // Arrange
      const { user, reply, replies } = await runOpenPrompt();
      reply.send({ type: 'text', text: 'No language' });
      await screen.findByText('No language');

      // Act
      await clickStop(user);

      // Assert
      expect(await screen.findByText('Stopped')).toBeInTheDocument();
      expect(reply.signal?.aborted).toBe(true);
      expect(screen.getByText('No language')).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      await user.type(screen.getByRole('textbox', { name: PROMPT_NAME }), 'Go on{Enter}');
      expect(replies[1]?.request.messages).toEqual([
        { role: 'user', text: 'Hello' },
        { role: 'assistant', text: 'No language' },
        { role: 'user', text: 'Go on' },
      ]);
    });

    it('should not stop the reply with the second half of a double click on Run', async () => {
      // Arrange
      const user = userEvent.setup();
      const replies = mockPlayground(() => 'open');
      renderApp(playgroundWith(CLAUDE));
      await user.type(await screen.findByRole('textbox', { name: PROMPT_NAME }), 'Hello');

      // Act
      await user.click(screen.getByRole('button', { name: 'Run' }));
      await user.click(screen.getByRole('button', { name: 'Stop' }));
      replies[0]?.send({ type: 'text', text: EMULATOR_REPLY }, REPLY_END);

      // Assert
      expect(await screen.findByText('end_turn')).toBeInTheDocument();
      expect(screen.queryByText('Stopped')).not.toBeInTheDocument();
      expect(replies).toHaveLength(1);
    });

    it('should run the next prompt at once when a reply has just ended', async () => {
      // Arrange
      const user = userEvent.setup();
      const replies = mockPlayground();
      renderApp(playgroundWith(CLAUDE));
      const input = await screen.findByRole('textbox', { name: PROMPT_NAME });
      await user.type(input, 'Hello');
      await user.click(screen.getByRole('button', { name: 'Run' }));
      await screen.findByText('end_turn');

      // Act
      fireEvent.change(input, { target: { value: 'Go on' } });
      fireEvent.click(screen.getByRole('button', { name: 'Run' }));

      // Assert
      await waitFor(() => expect(screen.getAllByText('end_turn')).toHaveLength(2));
      expect(replies).toHaveLength(2);
    });

    it('should keep a prompt that was stopped before any text came next to a new one', async () => {
      // Arrange
      const { user, replies } = await runOpenPrompt();
      const input = screen.getByRole('textbox', { name: PROMPT_NAME });
      await user.type(input, 'My next question');

      // Act
      await clickStop(user);
      const mark = await screen.findByText('Stopped');
      const chat = screen.getByRole('region', { name: 'Chat with Claude Sonnet 4.5' });
      const prompt = within(chat).getByText('Hello');
      await user.type(input, '{Enter}');

      // Assert
      expect(chat).toContainElement(mark);
      expect(prompt).toBeInTheDocument();
      // Converse takes no turn without a reply
      expect(replies[1]?.request.messages).toEqual([{ role: 'user', text: 'My next question' }]);
    });

    it('should put the prompt back when it is stopped before any text came', async () => {
      // Arrange
      const { user } = await runOpenPrompt();

      // Act
      await clickStop(user);

      // Assert
      expect(await screen.findByRole('button', { name: 'Run' })).toBeEnabled();
      expect(screen.getByRole('textbox', { name: PROMPT_NAME })).toHaveValue('Hello');
      expect(screen.queryByText('Failed to run the prompt')).not.toBeInTheDocument();
    });

    it('should close the connection when the page is left', async () => {
      // Arrange
      const { page, reply } = await runOpenPrompt();

      // Act
      page.unmount();

      // Assert
      expect(reply.signal?.aborted).toBe(true);
    });

    it.each([
      [
        'an error of the model',
        { type: 'error', error: { code: 'ModelStreamErrorException', message: 'It stopped.' } },
        'It stopped.',
      ],
      ['a lost connection', null, 'The connection to the Playground API broke off.'],
    ] as const)('should keep the text and show %s', async (_label, event, message) => {
      // Arrange
      const { reply } = await runOpenPrompt();
      reply.send({ type: 'text', text: 'No language' });
      await screen.findByText('No language');

      // Act
      if (event) reply.send(event);
      else reply.breakOff();

      // Assert
      expect(await screen.findByText('The response broke off')).toBeInTheDocument();
      expect(screen.getByText(message)).toBeInTheDocument();
      expect(screen.getByText('No language')).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: PROMPT_NAME })).toHaveValue('');
      expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled();
    });
  });

  describe('in compare mode', () => {
    function column(index: number) {
      return within(screen.getByRole('region', { name: `Model ${index}` }));
    }

    async function compareClaudeWithNova(plan?: Parameters<typeof mockPlayground>[0]) {
      const user = userEvent.setup();
      const replies = mockPlayground(plan);
      renderApp(playgroundWith(CLAUDE));
      await user.click(await screen.findByRole('checkbox', { name: 'Compare mode' }));
      await user.click(column(2).getByRole('button', { name: 'Select model' }));
      await user.click(await screen.findByRole('option', { name: 'Amazon' }));
      await user.click(screen.getByRole('option', { name: /Nova Micro/ }));
      await user.click(screen.getByRole('button', { name: 'Apply' }));
      return { user, replies };
    }

    it('should send one prompt to each model with its own configurations', async () => {
      // Arrange
      const { user, replies } = await compareClaudeWithNova();
      await user.click(column(2).getByRole('button', { name: 'Open configurations' }));
      fireEvent.change(column(2).getByRole('spinbutton', { name: 'Maximum length' }), {
        target: { value: '64' },
      });

      // Act
      await user.type(screen.getByRole('textbox', { name: PROMPT_NAME }), 'Hello{Enter}');

      // Assert
      expect(await column(1).findByText(EMULATOR_REPLY)).toBeInTheDocument();
      expect(await column(2).findByText(EMULATOR_REPLY)).toBeInTheDocument();
      const sent = replies.map(({ request }) => [
        request.modelId,
        request.inferenceConfig.maxTokens,
      ]);
      expect(sent).toHaveLength(2);
      expect(sent[0]?.[0]).toBe(CLAUDE);
      expect(sent[0]?.[1]).not.toBe(64);
      expect(sent[1]?.[0]).toContain('amazon.nova-micro-v1:0');
      expect(sent[1]?.[1]).toBe(64);
      expect(screen.getAllByText('No model runs in the emulator')).toHaveLength(1);
    });

    it('should let the other models go on when one fails', async () => {
      // Arrange
      const { user, replies } = await compareClaudeWithNova(({ modelId }: ConverseRequest) =>
        modelId === CLAUDE
          ? { status: 400, body: errorBody('ValidationException', 'Not this one.') }
          : 'open',
      );

      // Act
      await user.type(screen.getByRole('textbox', { name: PROMPT_NAME }), 'Hello{Enter}');
      await column(1).findByText('Not this one.');
      replies[1]?.send({ type: 'text', text: EMULATOR_REPLY }, REPLY_END);

      // Assert
      expect(await column(2).findByText('end_turn')).toBeInTheDocument();
      expect(column(2).getByText(EMULATOR_REPLY)).toBeInTheDocument();
      expect(replies[1]?.signal?.aborted).toBe(false);
      expect(column(1).getByText('Failed to run the prompt')).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: PROMPT_NAME })).toHaveValue('');
    });

    it('should stop every running model at once', async () => {
      // Arrange
      const { user, replies } = await compareClaudeWithNova(() => 'open');
      await user.type(screen.getByRole('textbox', { name: PROMPT_NAME }), 'Hello{Enter}');
      for (const reply of replies) reply.send({ type: 'text', text: 'No language' });
      await column(1).findByText('No language');
      await column(2).findByText('No language');

      // Act
      await clickStop(user);

      // Assert
      expect(await column(1).findByText('Stopped')).toBeInTheDocument();
      expect(await column(2).findByText('Stopped')).toBeInTheDocument();
      expect(replies.map(({ signal }) => signal?.aborted)).toEqual([true, true]);
    });

    it('should compare at most three models and keep at least two', async () => {
      // Arrange
      const { user } = await compareClaudeWithNova();
      expect(screen.queryByRole('button', { name: 'Remove model' })).not.toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Add model' }));
      const isFull = screen.getByRole<HTMLButtonElement>('button', { name: 'Add model' }).disabled;
      await user.click(column(1).getByRole('button', { name: 'Remove model' }));

      // Assert
      expect(isFull).toBe(true);
      expect(screen.getAllByRole('region', { name: /^Model \d$/ })).toHaveLength(2);
      expect(column(1).getByRole('heading', { name: 'Nova Micro' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Remove model' })).not.toBeInTheDocument();
    });

    it('should go back to the first chat when it is turned off', async () => {
      // Arrange
      const { user } = await compareClaudeWithNova();
      await user.type(screen.getByRole('textbox', { name: PROMPT_NAME }), 'Hello{Enter}');
      await column(1).findByText(EMULATOR_REPLY);
      await column(2).findByText(EMULATOR_REPLY);

      // Act
      await user.click(screen.getByRole('checkbox', { name: 'Compare mode' }));

      // Assert
      expect(screen.getByRole('heading', { level: 2, name: 'Claude Sonnet 4.5' })).toBeVisible();
      expect(screen.queryByRole('heading', { level: 2, name: 'Nova Micro' })).toBeNull();
      expect(screen.getAllByText(EMULATOR_REPLY)).toHaveLength(1);
    });
  });
});
