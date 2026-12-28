import { fireEvent, screen, within } from '@testing-library/react';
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
      await user.click(await screen.findByRole('button', { name: 'Configure tools' }));
      return screen.findByRole('dialog', { name: 'Configure tools' });
    }

    async function choose(user: UserEvent, field: HTMLElement, option: RegExp): Promise<void> {
      await user.click(field);
      await user.click(await screen.findByRole('option', { name: option }));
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
      await user.click(within(dialog).getByRole('button', { name: 'Add tool' }));
      const tool = within(within(dialog).getByRole('group', { name: 'Tool 1' }));
      await user.type(tool.getByRole('textbox', { name: 'Name' }), 'clock');
      fireEvent.change(tool.getByLabelText('Input schema of tool 1'), {
        target: { value: '{"type":"object"}' },
      });
      await choose(user, within(dialog).getByRole('button', { name: /Tool choice/ }), /^clock/);
      await user.click(within(dialog).getByRole('button', { name: 'Apply' }));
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

    it('should keep the dialog open while a tool has an error', async () => {
      // Arrange
      const user = userEvent.setup();
      mockPrompt(prompt());
      renderApp(BUILDER_PATH);

      // Act
      const dialog = await openToolsDialog(user);
      await user.click(within(dialog).getByRole('button', { name: 'Add tool' }));
      await user.click(within(dialog).getByRole('button', { name: 'Apply' }));

      // Assert
      expect(within(dialog).getByText('Enter a name.')).toBeInTheDocument();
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
      await choose(
        user,
        screen.getByRole('button', { name: /Prompt caching/ }),
        /^Tools, system instructions(?!, and)/,
      );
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
      await user.click(within(dialog).getByRole('button', { name: 'Remove tool 1' }));
      await user.click(within(dialog).getByRole('button', { name: 'Apply' }));
      await user.click(screen.getByRole('button', { name: 'Save draft' }));
      const stored = await screen.findByLabelText('Stored tools');
      expect(stored).toHaveTextContent('Tool choice: Any');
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
      await user.click(within(dialog).getByRole('button', { name: 'Remove tool 1' }));
      await user.click(within(dialog).getByRole('button', { name: 'Apply' }));
      await user.click(screen.getByRole('button', { name: 'Save draft' }));
      const stored = await screen.findByLabelText('Stored prompt caching');
      expect(stored).toHaveTextContent('Prompt caching: Tools');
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
