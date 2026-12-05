import { describe, expect, it } from 'vitest';

import type { ModelOptions } from '../../bedrock-types';
import {
  claudeSonnet,
  createFoundationModel,
  modelOptions,
  novaMicro,
  novaMicroProfile,
} from '../catalog-test-data';
import { selectionForModelId } from './playground-model';

describe('selectionForModelId', () => {
  it('should choose a foundation model on demand by its id or ARN', () => {
    // Act
    const byId = selectionForModelId(claudeSonnet.modelId, modelOptions);
    const byArn = selectionForModelId(claudeSonnet.modelArn, modelOptions);

    // Assert
    expect(byId).toMatchObject({ inferenceProfile: null, invocationId: claudeSonnet.modelId });
    expect(byArn).toEqual(byId);
  });

  it('should choose a system inference profile and the model it routes to', () => {
    // Act
    const selection = selectionForModelId(novaMicroProfile.id, modelOptions);

    // Assert
    expect(selection).toMatchObject({
      model: novaMicro,
      inferenceProfile: novaMicroProfile,
      invocationId: novaMicroProfile.id,
    });
  });

  it('should fall back to the first profile of a model without on-demand inference', () => {
    // Arrange
    const provisionedOnly = { ...novaMicro, inferenceTypesSupported: ['PROVISIONED'] };
    const options: ModelOptions = {
      models: [provisionedOnly],
      inferenceProfiles: [novaMicroProfile],
    };

    // Act
    const selection = selectionForModelId(novaMicro.modelId, options);

    // Assert
    expect(selection?.invocationId).toBe(novaMicroProfile.id);
  });

  it.each([
    ['an unknown id', 'acme.unknown-v1'],
    ['a model without text output', 'amazon.titan-embed-text-v2:0'],
  ])('should choose nothing for %s', (_label, modelId) => {
    // Act
    const selection = selectionForModelId(modelId, modelOptions);

    // Assert
    expect(selection).toBeNull();
  });

  it('should choose nothing for a provisioned-only model without a profile', () => {
    // Arrange
    const options: ModelOptions = {
      models: [createFoundationModel({ inferenceTypesSupported: ['PROVISIONED'] })],
      inferenceProfiles: [],
    };

    // Act
    const selection = selectionForModelId(claudeSonnet.modelId, options);

    // Assert
    expect(selection).toBeNull();
  });
});
