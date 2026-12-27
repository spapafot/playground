import type { GetGuardrailResponse } from '@aws-sdk/client-bedrock';
import { describe, expect, it } from 'vitest';
import { toLimitedCheckDtos } from './guardrail-limits.js';

function guardrail(policies: Partial<GetGuardrailResponse>): GetGuardrailResponse {
  return policies as GetGuardrailResponse;
}

describe('toLimitedCheckDtos', () => {
  it('should name the entries that are off or only detect, in every policy', () => {
    // Act
    const checks = toLimitedCheckDtos(
      guardrail({
        contentPolicy: {
          filters: [
            {
              type: 'VIOLENCE',
              inputStrength: 'HIGH',
              outputStrength: 'HIGH',
              inputAction: 'NONE',
              outputEnabled: false,
            },
          ],
        },
        topicPolicy: {
          topics: [{ name: 'Investing', definition: 'Advice.', inputAction: 'NONE' }],
        },
        wordPolicy: {
          words: [{ text: 'zanzibar', inputEnabled: false, outputEnabled: false }],
          managedWordLists: [{ type: 'PROFANITY', outputAction: 'NONE' }],
        },
        sensitiveInformationPolicy: {
          piiEntities: [{ type: 'EMAIL', action: 'ANONYMIZE', inputAction: 'BLOCK' }],
          regexes: [{ name: 'order', pattern: 'ORD', action: 'BLOCK', outputEnabled: false }],
        },
        contextualGroundingPolicy: {
          filters: [
            { type: 'GROUNDING', threshold: 0.7, action: 'NONE' },
            { type: 'RELEVANCE', threshold: 0.7, enabled: false },
          ],
        },
      }),
    );

    // Assert
    expect(checks).toEqual([
      { list: 'contentFilters', entry: 'VIOLENCE', prompts: 'NONE', responses: 'OFF' },
      { list: 'deniedTopics', entry: 'Investing', prompts: 'NONE', responses: null },
      { list: 'words', entry: 'zanzibar', prompts: 'OFF', responses: 'OFF' },
      { list: 'profanityFilter', entry: 'PROFANITY', prompts: null, responses: 'NONE' },
      { list: 'piiEntities', entry: 'EMAIL', prompts: 'BLOCK', responses: null },
      { list: 'regexes', entry: 'order', prompts: null, responses: 'OFF' },
      { list: 'contextualGrounding', entry: 'GROUNDING', prompts: null, responses: 'NONE' },
      { list: 'contextualGrounding', entry: 'RELEVANCE', prompts: null, responses: 'OFF' },
    ]);
  });

  it('should name nothing when every entry works as it says', () => {
    // Act
    const checks = toLimitedCheckDtos(
      guardrail({
        contentPolicy: {
          filters: [
            {
              type: 'PROMPT_ATTACK',
              inputStrength: 'HIGH',
              outputStrength: 'NONE',
              inputAction: 'BLOCK',
              outputEnabled: false,
            },
          ],
        },
        sensitiveInformationPolicy: {
          piiEntities: [
            { type: 'EMAIL', action: 'ANONYMIZE', inputAction: 'ANONYMIZE', inputEnabled: true },
          ],
        },
      }),
    );

    // Assert
    expect(checks).toEqual([]);
  });
});
