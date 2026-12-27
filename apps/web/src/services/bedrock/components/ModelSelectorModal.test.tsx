import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { mockApi } from '../../../test/test-utils';
import type { FoundationModel, ModelOptions } from '../bedrock-types';
import { chooseInference, renderWithProviders } from './bedrock-component-test-utils';
import { ModelSelectorModal } from './ModelSelectorModal';

function model(overrides: Partial<FoundationModel>): FoundationModel {
  return {
    modelId: 'amazon.nova-pro-v1:0',
    modelArn: 'arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-pro-v1:0',
    modelName: 'Nova Pro',
    providerName: 'Amazon',
    inputModalities: ['TEXT', 'IMAGE'],
    outputModalities: ['TEXT'],
    responseStreamingSupported: true,
    customizationsSupported: [],
    inferenceTypesSupported: ['ON_DEMAND'],
    lifecycleStatus: 'ACTIVE',
    ...overrides,
  };
}

const HAIKU = model({
  modelId: 'anthropic.claude-3-haiku-20240307-v1:0',
  modelArn: 'arn:aws:bedrock:us-east-1::foundation-model/anthropic.claude-3-haiku-20240307-v1:0',
  modelName: 'Claude 3 Haiku',
  providerName: 'Anthropic',
});
const OPTIONS: ModelOptions = {
  models: [
    model({}),
    HAIKU,
    model({
      modelId: 'amazon.titan-embed',
      modelName: 'Titan Embeddings',
      outputModalities: ['EMBEDDING'],
    }),
  ],
  inferenceProfiles: [
    {
      id: 'us.anthropic.claude-3-haiku-20240307-v1:0',
      arn: 'arn:aws:bedrock:us-east-1:000000000000:inference-profile/us.anthropic.claude-3-haiku-20240307-v1:0',
      name: 'US Anthropic Claude 3 Haiku',
      description: null,
      status: 'ACTIVE',
      modelArns: [HAIKU.modelArn],
    },
  ],
};

describe('ModelSelectorModal', () => {
  it('should hand back the inference profile chosen for a model', async () => {
    // Arrange
    mockApi({ '/api/bedrock/model-options': { body: OPTIONS } });
    const onApply = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(<ModelSelectorModal visible onDismiss={vi.fn()} onApply={onApply} />);

    // Act
    await user.click(await screen.findByRole('option', { name: 'Anthropic' }));
    await user.click(screen.getByRole('option', { name: /Claude 3 Haiku/ }));
    await chooseInference(user, screen.getByRole('dialog'), /US Anthropic Claude 3 Haiku/);
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    // Assert
    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({
        invocationId: 'us.anthropic.claude-3-haiku-20240307-v1:0',
        inferenceProfile: expect.objectContaining({ name: 'US Anthropic Claude 3 Haiku' }),
      }),
    );
  });

  it('should default to on-demand and only offer the models the filter keeps', async () => {
    // Arrange
    mockApi({ '/api/bedrock/model-options': { body: OPTIONS } });
    const onApply = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(
      <ModelSelectorModal
        visible
        onDismiss={vi.fn()}
        onApply={onApply}
        filterModel={(candidate) => candidate.outputModalities.includes('TEXT')}
      />,
    );

    // Act
    await user.click(await screen.findByRole('option', { name: 'Amazon' }));
    const models = screen.getByRole('listbox', { name: '2. Models' });
    await user.click(within(models).getByRole('option', { name: /Nova Pro/ }));
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    // Assert
    expect(within(models).queryByRole('option', { name: /Titan Embeddings/ })).toBeNull();
    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({ invocationId: 'amazon.nova-pro-v1:0', inferenceProfile: null }),
    );
  });

  it('should show the ID of two models that have the same name', async () => {
    // Arrange
    const [firstModel] = OPTIONS.models;
    const twins = ['cohere.embed-english-v3:0', 'cohere.embed-english-v3:0:512'].map((modelId) => ({
      ...firstModel,
      modelId,
      modelName: 'Embed English',
      providerName: 'Cohere',
      inferenceTypesSupported: ['PROVISIONED'],
    }));
    mockApi({
      '/api/bedrock/model-options': { body: { ...OPTIONS, models: [...OPTIONS.models, ...twins] } },
    });
    const onApply = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(
      <ModelSelectorModal visible onDismiss={vi.fn()} onApply={onApply} choosesInference={false} />,
    );

    // Act
    await user.click(await screen.findByRole('option', { name: 'Cohere' }));
    await user.click(
      screen.getByRole('option', { name: 'Embed English (cohere.embed-english-v3:0:512)' }),
    );
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    // Assert
    expect(screen.getByText('cohere.embed-english-v3:0')).toBeInTheDocument();
    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({ invocationId: 'cohere.embed-english-v3:0:512' }),
    );
  });

  it('should open on Amazon and keep Apply disabled until a model is chosen', async () => {
    // Arrange
    mockApi({ '/api/bedrock/model-options': { body: OPTIONS } });

    // Act
    renderWithProviders(<ModelSelectorModal visible onDismiss={vi.fn()} onApply={vi.fn()} />);

    // Assert
    expect(await screen.findByRole('option', { name: 'Amazon' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    const models = screen.getByRole('listbox', { name: '2. Models' });
    expect(within(models).getByRole('option', { name: 'Nova Pro' })).toBeInTheDocument();
    expect(screen.getByText('Select a model to show inference options.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
  });

  it('should find models by the name of an inference profile', async () => {
    // Arrange
    mockApi({ '/api/bedrock/model-options': { body: OPTIONS } });
    const user = userEvent.setup();
    renderWithProviders(<ModelSelectorModal visible onDismiss={vi.fn()} onApply={vi.fn()} />);

    // Act
    await user.type(
      await screen.findByRole('searchbox', { name: 'Find available models and inference' }),
      'us anthropic',
    );

    // Assert
    const categories = screen.getByRole('listbox', { name: '1. Categories' });
    expect(
      within(categories)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['AAnthropic']);
    const models = screen.getByRole('listbox', { name: '2. Models' });
    expect(within(models).getAllByRole('option')).toHaveLength(1);
    expect(within(models).getByRole('option', { name: 'Claude 3 Haiku' })).toBeInTheDocument();
  });

  it('should offer a model without inference when only the model is chosen', async () => {
    const titan = model({
      modelId: 'amazon.titan-embed-image-v1:0',
      modelName: 'Titan Embed Image',
      inferenceTypesSupported: ['PROVISIONED'],
    });
    mockApi({ '/api/bedrock/model-options': { body: { models: [titan], inferenceProfiles: [] } } });
    const onApply = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(
      <ModelSelectorModal visible choosesInference={false} onDismiss={vi.fn()} onApply={onApply} />,
    );

    await user.click(await screen.findByRole('option', { name: /Titan Embed Image/ }));
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    expect(screen.queryByRole('heading', { name: '3. Inference' })).toBeNull();
    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({ model: titan, inferenceProfile: null }),
    );
  });
});
