import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { createFoundationModel, modelOptions, novaMicroProfile } from '../catalog-test-data';
import { SAMPLE_TEXT } from './TokenizerPage';

const TOKENIZER_PATH = '/bedrock/tokenizer';
const OPTIONS_API_PATH = '/api/bedrock/model-options';
const COUNT_API_PATH = '/api/bedrock/runtime/count-tokens';
const PROMPT_NAME = /Write a prompt/;

async function chooseClaude(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(await screen.findByRole('button', { name: 'Select model' }));
  const dialog = await screen.findByRole('dialog', { name: 'Select model' });
  await user.click(await within(dialog).findByRole('option', { name: 'Anthropic' }));
  await user.click(within(dialog).getByRole('option', { name: /Claude Sonnet 4\.5/ }));
  await user.click(within(dialog).getByRole('button', { name: 'Apply' }));
}

describe('TokenizerPage', () => {
  it('should keep the input disabled until a model is chosen', async () => {
    // Arrange
    mockApi({ [OPTIONS_API_PATH]: { body: modelOptions } });

    // Act
    renderApp(TOKENIZER_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: /Tokenizer/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Insert sample text' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Count tokens' })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: PROMPT_NAME })).toBeDisabled();
  });

  it('should offer only the models that can count tokens', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [OPTIONS_API_PATH]: { body: modelOptions } });
    renderApp(TOKENIZER_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Select model' }));

    // Assert
    const categories = await screen.findByRole('listbox', { name: '1. Categories' });
    expect(
      within(categories)
        .getAllByRole('option')
        .map((option) => option.getAttribute('aria-label')),
    ).toEqual(['Anthropic']);
  });

  it('should count the tokens of the prompt and show the result', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [OPTIONS_API_PATH]: { body: modelOptions },
      [`POST ${COUNT_API_PATH}`]: { body: { inputTokens: 1234 } },
    });
    renderApp(TOKENIZER_PATH);
    await chooseClaude(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Insert sample text' }));
    await user.click(screen.getByRole('button', { name: 'Count tokens' }));

    // Assert
    expect(await screen.findByText('1,234')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', COUNT_API_PATH)).toEqual([
      {
        modelId: 'anthropic.claude-sonnet-4-5-20250929-v1:0',
        messages: [{ role: 'user', text: SAMPLE_TEXT }],
      },
    ]);
  });

  it('should count with the model itself when it is only offered through a profile', async () => {
    // Arrange
    const user = userEvent.setup();
    const model = createFoundationModel({ inferenceTypesSupported: ['INFERENCE_PROFILE'] });
    const profile = {
      ...novaMicroProfile,
      id: `us.${model.modelId}`,
      name: 'US Claude Sonnet 4.5',
      modelArns: [model.modelArn],
    };
    const fetchMock = mockApi({
      [OPTIONS_API_PATH]: { body: { models: [model], inferenceProfiles: [profile] } },
      [`POST ${COUNT_API_PATH}`]: { body: { inputTokens: 2 } },
    });
    renderApp(TOKENIZER_PATH);
    await chooseClaude(user);

    // Act
    await user.type(screen.getByRole('textbox', { name: PROMPT_NAME }), 'Hello there');
    await user.click(screen.getByRole('button', { name: 'Count tokens' }));

    // Assert
    expect(getRequestBodies(fetchMock, 'POST', COUNT_API_PATH)).toEqual([
      expect.objectContaining({ modelId: model.modelId }),
    ]);
  });

  it('should show why the tokens could not be counted', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [OPTIONS_API_PATH]: { body: modelOptions },
      [`POST ${COUNT_API_PATH}`]: {
        status: 400,
        body: errorBody(
          'ValidationException',
          "The provided model doesn't support counting tokens.",
        ),
      },
    });
    renderApp(TOKENIZER_PATH);
    await chooseClaude(user);

    // Act
    await user.type(screen.getByRole('textbox', { name: PROMPT_NAME }), 'Hello there{Enter}');

    // Assert
    expect(await screen.findByText('Failed to count tokens')).toBeInTheDocument();
    expect(
      screen.getByText("The provided model doesn't support counting tokens."),
    ).toBeInTheDocument();
  });

  it('should clear the prompt', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [OPTIONS_API_PATH]: { body: modelOptions } });
    renderApp(TOKENIZER_PATH);
    await chooseClaude(user);
    await user.type(screen.getByRole('textbox', { name: PROMPT_NAME }), 'Hello');

    // Act
    await user.click(screen.getByRole('button', { name: 'Clear text' }));

    // Assert
    expect(screen.getByRole('textbox', { name: PROMPT_NAME })).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Count tokens' })).toBeDisabled();
  });
});
