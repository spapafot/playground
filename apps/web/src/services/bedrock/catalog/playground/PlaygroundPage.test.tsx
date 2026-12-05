import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  mockApi,
  type MockApiResponse,
  renderApp,
} from '../../../../test/test-utils';
import { createReply, modelOptions } from '../catalog-test-data';
import { EMPTY_CHAT_HINT } from './ChatTranscript';

const PLAYGROUND_PATH = '/bedrock/playground';
const OPTIONS_API_PATH = '/api/bedrock/model-options';
const CONVERSE_API_PATH = '/api/bedrock/runtime/converse';
const PROMPT_NAME = /Write a prompt/;

function mockPlayground(converse: MockApiResponse = { body: { reply: createReply() } }) {
  return mockApi({
    [OPTIONS_API_PATH]: { body: modelOptions },
    [`POST ${CONVERSE_API_PATH}`]: converse,
  });
}

function playgroundWith(modelId: string): string {
  return `${PLAYGROUND_PATH}?modelId=${encodeURIComponent(modelId)}`;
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
    const models = screen.getByRole('listbox', { name: '2. Models' });
    expect(within(models).getByRole('option', { name: /Nova Micro/ })).toBeInTheDocument();
    expect(within(models).queryByRole('option', { name: /Titan/ })).not.toBeInTheDocument();
  });

  it('should send the prompt with the settings and show the reply with its metrics', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPlayground();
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
    expect(await screen.findByText('No language model runs in this emulator.')).toBeInTheDocument();
    expect(screen.getByText('end_turn')).toBeInTheDocument();
    // Once in the reply and once in the Latency reading above the chat
    expect(screen.getAllByText('4 ms')).toHaveLength(2);
    expect(getRequestBodies(fetchMock, 'POST', CONVERSE_API_PATH)).toEqual([
      {
        modelId: 'anthropic.claude-sonnet-4-5-20250929-v1:0',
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
    const fetchMock = mockPlayground();
    renderApp(playgroundWith('us.amazon.nova-micro-v1:0'));
    const prompt = await screen.findByRole('textbox', { name: PROMPT_NAME });

    // Act
    await user.type(prompt, 'Hello there{Enter}');
    await screen.findByText('No language model runs in this emulator.');
    await user.type(prompt, 'Tell me more{Enter}');
    await screen.findAllByText('No language model runs in this emulator.');

    // Assert
    expect(screen.getByRole('heading', { level: 2, name: 'Nova Micro' })).toBeInTheDocument();
    const bodies = getRequestBodies(fetchMock, 'POST', CONVERSE_API_PATH);
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toMatchObject({
      modelId: 'us.amazon.nova-micro-v1:0',
      messages: [
        { role: 'user', text: 'Hello there' },
        { role: 'assistant', text: 'No language model runs in this emulator.' },
        { role: 'user', text: 'Tell me more' },
      ],
    });
  });

  it('should add stop sequences to the request', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPlayground({
      body: {
        reply: createReply({
          text: 'No language model runs in this emulator',
          stopReason: 'stop_sequence',
        }),
      },
    });
    renderApp(playgroundWith('anthropic.claude-sonnet-4-5-20250929-v1:0'));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Open configurations' }));
    await user.type(screen.getByRole('textbox', { name: 'Stop sequence' }), 'emulator');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    await user.type(screen.getByRole('textbox', { name: PROMPT_NAME }), 'Hello');
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    expect(await screen.findByText('stop_sequence')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CONVERSE_API_PATH)[0]).toMatchObject({
      inferenceConfig: { stopSequences: ['emulator'] },
    });
  });

  it('should refuse to run with a temperature outside 0 to 1', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPlayground();
    renderApp(playgroundWith('anthropic.claude-sonnet-4-5-20250929-v1:0'));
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

  it('should put a refused prompt back into the input and show the error', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPlayground({
      status: 400,
      body: errorBody(
        'ValidationException',
        'The model cohere.command-light-text-v14 does not support the Converse API.',
      ),
    });
    renderApp(playgroundWith('cohere.command-light-text-v14'));

    // Act
    await user.type(await screen.findByRole('textbox', { name: PROMPT_NAME }), 'Hello');
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    expect(await screen.findByText('Failed to run the prompt')).toBeInTheDocument();
    expect(screen.getByText(/does not support the Converse API/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: PROMPT_NAME })).toHaveValue('Hello');
    expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled();
  });

  it('should clear the chat', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPlayground();
    renderApp(playgroundWith('anthropic.claude-sonnet-4-5-20250929-v1:0'));
    await user.type(await screen.findByRole('textbox', { name: PROMPT_NAME }), 'Hello{Enter}');
    await screen.findByText('No language model runs in this emulator.');

    // Act
    await user.click(screen.getByRole('button', { name: 'Clear' }));

    // Assert
    expect(screen.queryByText('No language model runs in this emulator.')).not.toBeInTheDocument();
    expect(screen.getByText(EMPTY_CHAT_HINT)).toBeInTheDocument();
  });

  it('should show the empty chat with no readings until the first reply', async () => {
    // Arrange
    mockPlayground();

    // Act
    renderApp(playgroundWith('anthropic.claude-sonnet-4-5-20250929-v1:0'));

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
    renderApp(playgroundWith('anthropic.claude-sonnet-4-5-20250929-v1:0'));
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
});
