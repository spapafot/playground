import { describe, expect, it } from 'vitest';

import type { FoundationModel, SystemInferenceProfile } from '../bedrock-types';
import { matchesModelSearch, providerInitials } from './model-selection';

const HAIKU: FoundationModel = {
  modelId: 'anthropic.claude-3-haiku-20240307-v1:0',
  modelArn: 'arn:aws:bedrock:us-east-1::foundation-model/anthropic.claude-3-haiku-20240307-v1:0',
  modelName: 'Claude 3 Haiku',
  providerName: 'Anthropic',
  inputModalities: ['TEXT'],
  outputModalities: ['TEXT'],
  responseStreamingSupported: true,
  customizationsSupported: [],
  inferenceTypesSupported: ['ON_DEMAND'],
  lifecycleStatus: 'ACTIVE',
};
const HAIKU_PROFILE: SystemInferenceProfile = {
  id: 'us.anthropic.claude-3-haiku-20240307-v1:0',
  arn: 'arn:aws:bedrock:us-east-1:000000000000:inference-profile/us.anthropic.claude-3-haiku-20240307-v1:0',
  name: 'US Anthropic Claude 3 Haiku',
  description: null,
  status: 'ACTIVE',
  modelArns: [HAIKU.modelArn],
};

describe('providerInitials', () => {
  it.each([
    ['Amazon', 'A'],
    ['Mistral AI', 'MA'],
    ['Z.AI', 'ZA'],
    ['xAI', 'X'],
    ['AI21 Labs', 'AL'],
  ])('should turn %s into %s', (providerName, initials) => {
    // Act
    const result = providerInitials(providerName);

    // Assert
    expect(result).toBe(initials);
  });
});

describe('matchesModelSearch', () => {
  it('should match on the model name, ID and provider, ignoring case', () => {
    // Act
    const matches = ['haiku', 'CLAUDE-3', 'anthropic'].map((text) =>
      matchesModelSearch(HAIKU, [], text),
    );

    // Assert
    expect(matches).toEqual([true, true, true]);
  });

  it('should match on a system inference profile that routes to the model', () => {
    // Act
    const withProfile = matchesModelSearch(HAIKU, [HAIKU_PROFILE], 'us anthropic');
    const withoutProfile = matchesModelSearch(HAIKU, [], 'us anthropic');

    // Assert
    expect(withProfile).toBe(true);
    expect(withoutProfile).toBe(false);
  });

  it('should match every model when the search is blank', () => {
    // Act
    const result = matchesModelSearch(HAIKU, [], '   ');

    // Assert
    expect(result).toBe(true);
  });
});
