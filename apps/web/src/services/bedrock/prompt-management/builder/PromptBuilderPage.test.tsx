import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  changedTwiceElsewhere,
  doubleClickAroundAnswer,
} from '../../components/bedrock-component-test-utils';
import {
  BUILDER_PATH,
  CLOCK_TOOL,
  emptyPrompt,
  MODEL_ID,
  NO_TOOLS,
  prompt,
  PROMPT_API,
  PROMPTS_API,
  promptSummary,
  textTemplate,
  WEATHER_TOOL,
} from '../prompt-test-data';
import type { Prompt } from '../prompt-types';

const CONVERSE_API = '/api/bedrock/runtime/converse';
const READ = `GET ${PROMPT_API}`;
const SAVE = `PATCH ${PROMPT_API}`;
const SETTINGS = {
  modelId: MODEL_ID,
  agentArn: null,
  temperature: 0.5,
  topP: null,
  maxTokens: 300,
  stopSequences: [],
  additionalModelRequestFields: null,
};
const LOADED = {
  template: textTemplate('Summarize {{topic}}'),
  settings: SETTINGS,
  toolConfiguration: NO_TOOLS,
  caching: 'NONE',
};
const REPLY = {
  text: 'No language model runs in this emulator.',
  stopReason: 'end_turn',
  inputTokens: 4,
  outputTokens: 8,
  totalTokens: 12,
  latencyMs: 1,
  toolUses: [],
  cacheReadInputTokens: 0,
  cacheWriteInputTokens: 0,
};

function mockPrompt(stored: Prompt, routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({ [READ]: { body: { prompt: stored } }, ...routes });
}

function withText(text: string): Prompt {
  const stored = prompt();
  return { ...stored, template: { ...stored.template!, ...textTemplate(text) } };
}

async function typeMessage(text: string): Promise<void> {
  fireEvent.change(await screen.findByRole('textbox', { name: 'User message' }), {
    target: { value: text },
  });
}

describe('PromptBuilderPage', () => {
  it('should save only what changed and then allow a version of the draft', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPrompt(prompt(), {
      [SAVE]: { body: { prompt: prompt({ temperature: 0.9 }) } },
    });
    renderApp(BUILDER_PATH);
    const temperature = await screen.findByRole('spinbutton', { name: 'Temperature' });

    // Act
    fireEvent.change(temperature, { target: { value: '0.9' } });
    const isBlockedBefore = screen
      .getByRole('button', { name: 'Create version' })
      .getAttribute('aria-disabled');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    // Assert
    expect(await screen.findByText('Draft of lc-prompt saved.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', PROMPT_API)).toEqual([
      {
        settings: { ...SETTINGS, temperature: 0.9 },
        loaded: LOADED,
      },
    ]);
    expect(isBlockedBefore).toBe('true');
    expect(screen.getByRole('button', { name: 'Create version' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('spinbutton', { name: 'Temperature' })).toHaveValue(0.9);
  });

  it('should create a version of the saved draft at once', async () => {
    // Arrange
    const user = userEvent.setup();
    const versionsApi = `${PROMPT_API}/versions`;
    const fetchMock = mockPrompt(prompt(), {
      [`POST ${versionsApi}`]: { status: 201, body: { version: promptSummary({ version: '1' }) } },
    });
    renderApp(BUILDER_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create version' }));

    // Assert
    expect(await screen.findByText('Version 1 of lc-prompt created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', versionsApi)).toEqual([{}]);
  });

  it('should add a stop sequence with Enter without saving and refuse it a second time', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPrompt(prompt());
    renderApp(BUILDER_PATH);
    const field = await screen.findByRole('textbox', { name: 'Stop sequence' });

    // Act
    await user.type(field, 'END{Enter}');
    const hasToken = screen.queryByRole('button', { name: 'Remove END' }) !== null;
    await user.type(field, 'END{Enter}');

    // Assert
    expect(hasToken).toBe(true);
    expect(screen.getAllByRole('button', { name: 'Remove END' })).toHaveLength(1);
    expect(getRequestBodies(fetchMock, 'PATCH', PROMPT_API)).toEqual([]);
  });

  it('should save a stop sequence that was typed without "Add"', async () => {
    // Arrange
    const user = userEvent.setup();
    const stored = prompt({ stopSequences: ['END'] });
    const fetchMock = mockPrompt(prompt(), { [SAVE]: { body: { prompt: stored } } });
    renderApp(BUILDER_PATH);

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Stop sequence' }), 'END');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    // Assert
    await screen.findByText('Draft of lc-prompt saved.');
    expect(getRequestBodies(fetchMock, 'PATCH', PROMPT_API)).toMatchObject([
      { settings: { ...SETTINGS, stopSequences: ['END'] } },
    ]);
    expect(screen.getByRole('textbox', { name: 'Stop sequence' })).toHaveValue('');
  });

  it('should run with a stop sequence that was typed without "Add"', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPrompt(withText('Hello'), {
      [`POST ${CONVERSE_API}`]: { body: { reply: REPLY } },
    });
    renderApp(BUILDER_PATH);

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Stop sequence' }), 'END');
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', CONVERSE_API)).toMatchObject([
        { inferenceConfig: { stopSequences: ['END'] } },
      ]),
    );
  });

  it('should take no text for a stop sequence that has no room', async () => {
    // Arrange
    mockPrompt(prompt({ stopSequences: ['A', 'B', 'C', 'D'] }));

    // Act
    renderApp(BUILDER_PATH);

    // Assert
    expect(await screen.findByRole('textbox', { name: 'Stop sequence' })).toBeDisabled();
  });

  it('should go back to the defaults of the model with Reset', async () => {
    // Arrange
    const user = userEvent.setup();
    const stored = prompt({ stopSequences: ['END'] });
    const fetchMock = mockPrompt(stored, { [SAVE]: { body: { prompt: stored } } });
    renderApp(BUILDER_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Reset inference parameters' }));
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    // Assert
    await screen.findByText('Draft of lc-prompt saved.');
    expect(getRequestBodies(fetchMock, 'PATCH', PROMPT_API)).toMatchObject([
      { settings: { ...SETTINGS, temperature: null, maxTokens: null } },
    ]);
  });

  it('should remove the model with everything that was set for it', async () => {
    // Arrange
    const user = userEvent.setup();
    const stored = prompt({ additionalModelRequestFields: { topK: 1 } });
    const fetchMock = mockPrompt(stored, { [SAVE]: { body: { prompt: emptyPrompt() } } });
    renderApp(BUILDER_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Remove model' }));
    const showsSelect = screen.queryByRole('button', { name: 'Select model' }) !== null;
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    // Assert
    expect(showsSelect).toBe(true);
    await screen.findByText('Draft of lc-prompt saved.');
    expect(getRequestBodies(fetchMock, 'PATCH', PROMPT_API)).toMatchObject([
      { settings: { ...SETTINGS, modelId: null, temperature: null, maxTokens: null } },
    ]);
  });

  it('should take only a JSON object as additional model request fields', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPrompt(prompt(), { [SAVE]: { body: { prompt: prompt() } } });
    renderApp(BUILDER_PATH);
    await user.click(
      await screen.findByRole('button', { name: 'Additional model request fields' }),
    );
    expect(
      screen.getByText('No additional model request fields are configured.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Configure' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Additional model request fields' }),
    );
    const editor = dialog.getByLabelText('Additional model request fields');

    // Act
    fireEvent.change(editor, { target: { value: '[1]' } });
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    const isRefused = dialog.queryByText('Enter a JSON object.') !== null;
    fireEvent.change(editor, { target: { value: '{"topK":1}' } });
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    // Assert
    expect(isRefused).toBe(true);
    await screen.findByText('Draft of lc-prompt saved.');
    expect(getRequestBodies(fetchMock, 'PATCH', PROMPT_API)).toMatchObject([
      { settings: { additionalModelRequestFields: { topK: 1 } } },
    ]);
  });

  it('should build on the saved draft when it is saved a second time', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPrompt(prompt(), { [SAVE]: { body: { prompt: withText('First') } } });
    renderApp(BUILDER_PATH);

    // Act
    await typeMessage('First');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    await screen.findByText('Draft of lc-prompt saved.');
    await typeMessage('Second');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    // Assert
    const [, second] = getRequestBodies(fetchMock, 'PATCH', PROMPT_API);
    expect(second).toMatchObject({
      template: textTemplate('Second'),
      loaded: { template: textTemplate('First') },
    });
  });

  it('should ask for a message before the first save', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPrompt(emptyPrompt());
    renderApp(BUILDER_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save draft' }));

    // Assert
    expect(screen.getByText('Enter a message.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', PROMPT_API)).toEqual([]);
  });

  it('should show the stored messages after a change elsewhere and save on the second try', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      changedElsewhere({
        read: READ,
        save: SAVE,
        before: { prompt: prompt() },
        after: { prompt: withText('Changed elsewhere') },
        saved: { status: 200, body: { prompt: withText('Mine') } },
      }),
    );
    renderApp(BUILDER_PATH);

    // Act
    await typeMessage('Mine');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    const stored = await screen.findByLabelText('Stored messages');
    const typedText = screen.getByRole('textbox', { name: 'User message' });
    expect(stored).toHaveTextContent('User: Changed elsewhere');
    expect(typedText).toHaveValue('Mine');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    // Assert
    expect(await screen.findByText('Draft of lc-prompt saved.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', PROMPT_API)[1]).toMatchObject({
      template: textTemplate('Mine'),
      loaded: { template: textTemplate('Changed elsewhere') },
    });
  });

  it('should not save over a second change elsewhere with the end of a double click', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      changedTwiceElsewhere({
        read: READ,
        save: SAVE,
        states: [
          { prompt: prompt() },
          { prompt: withText('Their first text') },
          { prompt: withText('Their second text') },
        ],
        saved: { body: { prompt: withText('Mine') } },
      }),
    );
    renderApp(BUILDER_PATH);
    await typeMessage('Mine');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    await screen.findByText(/Their first text/);

    // Act
    await doubleClickAroundAnswer('Save draft', 'Their second text');

    // Assert
    expect(getRequestBodies(fetchMock, 'PATCH', PROMPT_API)).toHaveLength(2);
    expect(screen.getByText(/Their second text/)).toBeInTheDocument();
  });

  it('should save once for a double click', async () => {
    // Arrange
    const fetchMock = mockPrompt(prompt(), { [SAVE]: { body: { prompt: withText('Mine') } } });
    renderApp(BUILDER_PATH);
    await typeMessage('Mine');

    // Act
    await doubleClickAroundAnswer('Save draft', 'Draft of lc-prompt saved.');

    // Assert
    expect(getRequestBodies(fetchMock, 'PATCH', PROMPT_API)).toHaveLength(1);
    expect(screen.queryByText('The draft has no changes to save.')).not.toBeInTheDocument();
  });

  it('should name the stored settings that the second save replaces with those of the form', async () => {
    // Arrange
    const user = userEvent.setup();
    const elsewhere = { modelId: 'other.model-v1:0', stopSequences: ['THEIRS'] };
    const fetchMock = mockApi(
      changedElsewhere({
        read: READ,
        save: SAVE,
        before: { prompt: prompt() },
        after: { prompt: prompt(elsewhere) },
        saved: { status: 200, body: { prompt: prompt({ temperature: 1 }) } },
      }),
    );
    renderApp(BUILDER_PATH);

    // Act
    fireEvent.change(await screen.findByRole('spinbutton', { name: 'Temperature' }), {
      target: { value: '1' },
    });
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    const stored = await screen.findByLabelText('Stored configurations');
    expect(stored).toHaveTextContent(
      'Model: other.model-v1:0 Temperature: 0.5 Stop sequences: ["THEIRS"]',
    );
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    // Assert
    expect(await screen.findByText('Draft of lc-prompt saved.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', PROMPT_API)[1]).toMatchObject({
      settings: { ...SETTINGS, temperature: 1 },
      loaded: { settings: { ...SETTINGS, ...elsewhere } },
    });
  });

  describe('tools and prompt caching', () => {
    const WITH_TOOL = {
      tools: [WEATHER_TOOL],
      toolChoice: { type: 'tool' as const, name: WEATHER_TOOL.name },
    };

    async function openToolsDialog(user: UserEvent): Promise<HTMLElement> {
      const section = await screen.findByRole('button', { name: 'Tools' });
      if (section.getAttribute('aria-expanded') === 'false') await user.click(section);
      await user.click(await screen.findByRole('button', { name: 'Configure Tools' }));
      return screen.findByRole('dialog', { name: 'Configure Tools' });
    }

    function changeTools(dialog: HTMLElement, text: string): void {
      fireEvent.change(within(dialog).getByLabelText('Tools settings'), {
        target: { value: text },
      });
    }

    it('should add a tool that the model has to use and save only the tools', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockPrompt(prompt(), {
        [SAVE]: { body: { prompt: prompt({ toolConfiguration: WITH_TOOL }) } },
      });
      renderApp(BUILDER_PATH);

      // Act
      const dialog = await openToolsDialog(user);
      changeTools(
        dialog,
        '{"toolChoice":{"tool":{"name":"clock"}},"tools":[{"toolSpec":{"name":"clock","inputSchema":{"json":{"type":"object"}}}}]}',
      );
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      expect(dialog).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Save draft' }));

      // Assert
      expect(await screen.findByText('Draft of lc-prompt saved.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', PROMPT_API)).toEqual([
        {
          toolConfiguration: {
            tools: [CLOCK_TOOL],
            toolChoice: { type: 'tool', name: 'clock' },
          },
          loaded: LOADED,
        },
      ]);
    });

    it('should start from an example and keep the dialog open while a tool has an error', async () => {
      // Arrange
      const user = userEvent.setup();
      mockPrompt(prompt());
      renderApp(BUILDER_PATH);

      // Act
      const dialog = await openToolsDialog(user);
      await user.click(within(dialog).getByRole('button', { name: 'Add an example' }));
      const example = (within(dialog).getByLabelText('Tools settings') as HTMLTextAreaElement)
        .value;
      changeTools(dialog, example.replace('"name": "get_weather"', '"name": ""'));
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      expect(within(dialog).getByText('Tool 1 needs a "name".')).toBeInTheDocument();
    });

    it('should ask for a system prompt before it caches one', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockPrompt(prompt(), {
        [SAVE]: { body: { prompt: prompt({ caching: 'SYSTEM' }) } },
      });
      renderApp(BUILDER_PATH);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Caching' }));
      await user.click(screen.getByRole('radio', { name: 'Tools + System instructions' }));
      await user.click(screen.getByRole('button', { name: 'Save draft' }));
      const message = screen.getByText(/The prompt has no system instructions/);
      await user.type(screen.getByRole('textbox', { name: 'System instructions' }), 'Be brief');
      expect(message).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Save draft' }));

      // Assert
      expect(await screen.findByText('Draft of lc-prompt saved.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', PROMPT_API)).toEqual([
        {
          template: { ...textTemplate('Summarize {{topic}}'), system: 'Be brief' },
          caching: 'SYSTEM',
          loaded: LOADED,
        },
      ]);
    });

    it('should keep the closed sections open while their errors are corrected', async () => {
      const user = userEvent.setup();
      mockPrompt(prompt());
      renderApp(BUILDER_PATH);
      const caching = await screen.findByRole('button', { name: 'Caching' });
      const length = screen.getByRole('button', { name: 'Length' });
      const maxTokens = screen.getByRole('spinbutton', { name: 'Maximum output tokens' });
      await user.click(caching);
      await user.click(screen.getByRole('radio', { name: 'Tools + System instructions' }));
      await user.clear(maxTokens);
      await user.type(maxTokens, '0');
      await user.click(caching);
      await user.click(length);
      for (const section of [caching, length]) {
        expect(section).toHaveAttribute('aria-expanded', 'false');
      }

      await user.click(screen.getByRole('button', { name: 'Save draft' }));
      for (const section of [caching, length]) {
        expect(section).toHaveAttribute('aria-expanded', 'true');
      }

      await user.type(maxTokens, '{Backspace}5');
      await user.type(screen.getByRole('textbox', { name: 'System instructions' }), 'Be brief');
      for (const section of [caching, length]) {
        expect(section).toHaveAttribute('aria-expanded', 'true');
      }
    });

    it('should show the stored tools after a change elsewhere and save on the second try', async () => {
      // Arrange
      const user = userEvent.setup();
      const theirs = { tools: [CLOCK_TOOL], toolChoice: { type: 'any' as const } };
      const fetchMock = mockApi(
        changedElsewhere({
          read: READ,
          save: SAVE,
          before: { prompt: prompt({ toolConfiguration: WITH_TOOL }) },
          after: { prompt: prompt({ toolConfiguration: theirs }) },
          saved: { status: 200, body: { prompt: prompt() } },
        }),
      );
      renderApp(BUILDER_PATH);

      // Act
      const dialog = await openToolsDialog(user);
      changeTools(dialog, '');
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await user.click(screen.getByRole('button', { name: 'Save draft' }));
      const stored = await screen.findByLabelText('Stored tools');
      expect(stored).toHaveTextContent('"any": {}');
      expect(stored).toHaveTextContent('"name": "clock"');
      await user.click(screen.getByRole('button', { name: 'Save draft' }));

      // Assert
      expect(await screen.findByText('Draft of lc-prompt saved.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', PROMPT_API)[1]).toEqual({
        toolConfiguration: NO_TOOLS,
        loaded: { ...LOADED, toolConfiguration: theirs },
      });
    });

    it('should name the caching that the second save turns off with the tools', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(
        changedElsewhere({
          read: READ,
          save: SAVE,
          before: { prompt: prompt({ toolConfiguration: WITH_TOOL }) },
          after: { prompt: prompt({ toolConfiguration: WITH_TOOL, caching: 'TOOLS' }) },
          saved: { status: 200, body: { prompt: prompt() } },
        }),
      );
      renderApp(BUILDER_PATH);

      // Act
      const dialog = await openToolsDialog(user);
      changeTools(dialog, '');
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await user.click(screen.getByRole('button', { name: 'Save draft' }));
      const stored = await screen.findByLabelText('Stored caching');
      expect(stored).toHaveTextContent('Caching: Tools');
      await user.click(screen.getByRole('button', { name: 'Save draft' }));

      // Assert
      expect(await screen.findByText('Draft of lc-prompt saved.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', PROMPT_API)[1]).toMatchObject({
        toolConfiguration: NO_TOOLS,
        caching: 'NONE',
        loaded: { caching: 'TOOLS' },
      });
    });

    it('should run the prompt with its tools and show the tool call and the cached tokens', async () => {
      // Arrange
      const user = userEvent.setup();
      const stored = { ...withText('Hello'), toolConfiguration: WITH_TOOL };
      const fetchMock = mockPrompt(
        { ...stored, caching: 'MESSAGES' },
        {
          [`POST ${CONVERSE_API}`]: {
            body: {
              reply: {
                ...REPLY,
                text: '',
                toolUses: [{ name: 'get_weather', input: { city: 'city' } }],
                stopReason: 'tool_use',
                cacheWriteInputTokens: 21,
              },
            },
          },
        },
      );
      renderApp(BUILDER_PATH);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Run' }));

      // Assert
      expect(await screen.findByLabelText('Input for get_weather')).toHaveTextContent(
        '{ "city": "city" }',
      );
      expect(screen.getByText('Tokens written to cache')).toBeInTheDocument();
      expect(screen.queryByLabelText('Model response')).not.toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', CONVERSE_API)).toMatchObject([
        { toolConfiguration: WITH_TOOL, caching: 'MESSAGES' },
      ]);
    });
  });

  it('should show why a save was refused and keep what was typed', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPrompt(prompt(), {
      [SAVE]: { status: 400, body: errorBody('ValidationException', 'The model is unknown.') },
    });
    renderApp(BUILDER_PATH);

    // Act
    await typeMessage('Mine');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    // Assert
    expect(await screen.findByText('The model is unknown.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'User message' })).toHaveValue('Mine');
  });

  it('should run the prompt with the test values and show the reply', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPrompt(prompt(), {
      [`POST ${CONVERSE_API}`]: { body: { reply: REPLY } },
    });
    renderApp(BUILDER_PATH);

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Value of topic' }), 'cats');
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    expect(await screen.findByLabelText('Model response')).toHaveTextContent(REPLY.text);
    expect(screen.getByRole('group', { name: 'Question' })).toHaveTextContent('Summarize cats');
    expect(getRequestBodies(fetchMock, 'POST', CONVERSE_API)).toEqual([
      {
        modelId: MODEL_ID,
        messages: [{ role: 'user', text: 'Summarize cats' }],
        inferenceConfig: { temperature: 0.5, maxTokens: 300, stopSequences: [] },
      },
    ]);
  });

  it('should leave a variable without a test value in the prompt as it is', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPrompt(withText('Use {{constructor}} for {{topic}}'), {
      [`POST ${CONVERSE_API}`]: { body: { reply: REPLY } },
    });
    renderApp(BUILDER_PATH);

    // Act
    const topic = await screen.findByRole('textbox', { name: 'Value of topic' });
    await user.type(topic, 'a');
    await user.clear(topic);
    await user.click(screen.getByRole('button', { name: 'Run' }));
    await screen.findByLabelText('Model response');

    // Assert
    expect(screen.getByRole('textbox', { name: 'Value of constructor' })).toHaveValue('');
    expect(getRequestBodies(fetchMock, 'POST', CONVERSE_API)).toMatchObject([
      { messages: [{ role: 'user', text: 'Use {{constructor}} for {{topic}}' }] },
    ]);
  });

  it('should offer inference parameters and a run only once a model is selected', async () => {
    // Act
    mockPrompt(emptyPrompt());
    renderApp(BUILDER_PATH);

    // Assert
    expect(await screen.findByText('Select a resource to test')).toBeInTheDocument();
    expect(
      screen.getByText('Select model above to view inference configurations'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('spinbutton', { name: 'Temperature' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
  });

  it('should clear the test window, close it and open it again with Test', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPrompt(prompt(), { [`POST ${CONVERSE_API}`]: { body: { reply: REPLY } } });
    renderApp(BUILDER_PATH);
    await user.click(await screen.findByRole('button', { name: 'Run' }));
    const reply = await screen.findByLabelText('Model response');
    expect(screen.getByRole('button', { name: 'Test' })).toHaveAttribute('aria-disabled', 'true');

    // Act
    await user.click(screen.getByRole('button', { name: 'Clear the test window' }));
    expect(reply).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close panel', hidden: true }));
    await user.click(screen.getByRole('button', { name: 'Test' }));

    // Assert
    expect(screen.getByRole('button', { name: 'Test' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('should keep the test window closed after a save when the user closed it', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPrompt(prompt(), { [SAVE]: { body: { prompt: withText('Mine') } } });
    renderApp(BUILDER_PATH);
    await typeMessage('Mine');
    await user.click(screen.getByRole('button', { name: 'Close panel', hidden: true }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    await screen.findByText('Draft of lc-prompt saved.');

    // Assert
    expect(screen.getByRole('button', { name: 'Test' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should delete the prompt and go back to the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPrompt(prompt(), {
      [`DELETE ${PROMPT_API}`]: { status: 204 },
      [`GET ${PROMPTS_API}`]: { body: { prompts: [] } },
    });
    renderApp(BUILDER_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Delete prompt?' }));
    await user.type(dialog.getByRole('textbox'), 'confirm');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Prompt lc-prompt deleted.')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Prompt Management' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      PROMPT_API,
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('should add an assistant message after a user message and remove it again', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPrompt(prompt());
    renderApp(BUILDER_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Add message' }));
    const added = screen.getByRole('textbox', { name: 'Assistant message 2' });
    expect(added).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove message 2' }));

    // Assert
    expect(added).not.toBeInTheDocument();
  });

  it('should not let messages with images be edited', async () => {
    // Arrange
    const stored = prompt();
    mockPrompt({ ...stored, template: { ...stored.template!, hasOtherContent: true } });

    // Act
    renderApp(BUILDER_PATH);

    // Assert
    expect(await screen.findByRole('textbox', { name: 'User message' })).toHaveAttribute(
      'readonly',
    );
    expect(
      within(screen.getByRole('main')).getByText(/content other than text/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add message' })).not.toBeInTheDocument();
  });
});
