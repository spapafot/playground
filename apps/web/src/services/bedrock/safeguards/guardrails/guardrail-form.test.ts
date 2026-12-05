import { describe, expect, it } from 'vitest';

import { guardrail } from '../safeguards-test-data';
import {
  defaultGuardrailValues,
  GUARDRAIL_STEP,
  isStepValid,
  parseExamples,
  toGuardrailInput,
  validateDetails,
  validateReasoning,
  validateTopic,
  valuesFromGuardrail,
} from './guardrail-form';

const VERSION_ARN =
  'arn:aws:bedrock:us-east-1:000000000000:automated-reasoning-policy/pol123abc456:1';

describe('guardrail form', () => {
  describe('toGuardrailInput', () => {
    it('should send the prompt message for responses when the same message applies', () => {
      // Arrange
      const values = {
        ...defaultGuardrailValues(),
        name: ' lc-guardrail ',
        blockedOutputsMessaging: 'Other',
      };

      // Act
      const input = toGuardrailInput(values, true);

      // Assert
      expect(input).toMatchObject({
        name: 'lc-guardrail',
        blockedOutputsMessaging: 'Sorry, the model cannot answer this question.',
        contentFilters: [],
        tags: undefined,
      });
    });

    it('should leave out harmful categories set to None for prompts and responses', () => {
      // Arrange
      const defaults = defaultGuardrailValues();
      const values = {
        ...defaults,
        harmfulCategoriesEnabled: true,
        harmfulCategories: {
          ...defaults.harmfulCategories,
          HATE: { input: 'NONE' as const, output: 'NONE' as const },
        },
      };

      // Act
      const { contentFilters } = toGuardrailInput(values, false);

      // Assert
      expect(contentFilters?.map((filter) => filter.type)).toEqual([
        'INSULTS',
        'SEXUAL',
        'VIOLENCE',
        'MISCONDUCT',
      ]);
    });

    it('should send only the enabled grounding threshold', () => {
      // Arrange
      const values = {
        ...defaultGuardrailValues(),
        groundingEnabled: true,
        groundingThreshold: '0.55',
      };

      // Act
      const { contextualGrounding } = toGuardrailInput(values, false);

      // Assert
      expect(contextualGrounding).toEqual({
        groundingThreshold: 0.55,
        relevanceThreshold: undefined,
      });
    });
  });

  describe('valuesFromGuardrail', () => {
    it('should give back the same input for an unchanged draft', () => {
      // Arrange
      const draft = guardrail({
        contentFilters: [
          { type: 'HATE', inputStrength: 'LOW', outputStrength: 'HIGH' },
          { type: 'PROMPT_ATTACK', inputStrength: 'MEDIUM', outputStrength: 'NONE' },
        ],
        regexes: [{ name: 'order', pattern: 'ORD-[0-9]+', action: 'BLOCK', description: null }],
        contextualGrounding: { groundingThreshold: null, relevanceThreshold: 0.4 },
        automatedReasoning: { policyArns: [VERSION_ARN], confidenceThreshold: 0.8 },
      });

      // Act
      const values = valuesFromGuardrail(draft);
      const input = toGuardrailInput(values, false);

      // Assert
      expect(values.reasoningPolicies).toEqual([
        { policyId: 'pol123abc456', versionArn: VERSION_ARN },
      ]);
      expect(input).toEqual({
        name: draft.name,
        description: 'Blocks investment advice',
        blockedInputMessaging: draft.blockedInputMessaging,
        blockedOutputsMessaging: draft.blockedOutputsMessaging,
        contentFilters: draft.contentFilters,
        deniedTopics: draft.deniedTopics,
        words: draft.words,
        profanityFilter: true,
        piiEntities: draft.piiEntities,
        regexes: [
          { name: 'order', pattern: 'ORD-[0-9]+', action: 'BLOCK', description: undefined },
        ],
        contextualGrounding: { groundingThreshold: undefined, relevanceThreshold: 0.4 },
        automatedReasoning: { policyArns: [VERSION_ARN], confidenceThreshold: 0.8 },
        tags: undefined,
      });
    });
  });

  describe('validation', () => {
    it.each([
      ['', 'Enter a name.'],
      ['a'.repeat(51), 'The name can have up to 50 characters.'],
      ['has space', 'Valid characters are a-z, A-Z, 0-9, _ (underscore) and - (hyphen).'],
    ])('should refuse the name "%s"', (name, message) => {
      expect(validateDetails({ ...defaultGuardrailValues(), name }).name).toBe(message);
    });

    it('should refuse a denied topic named like another one or with six phrases', () => {
      // Act
      const errors = validateTopic(
        { name: 'Taxes', definition: 'Tax advice.', examples: ['a', 'b', 'c', 'd', 'e', 'f'] },
        ['Taxes'],
      );

      // Assert
      expect(errors).toEqual({
        name: 'Another denied topic has this name.',
        definition: undefined,
        examples: 'Add up to 5 phrases of up to 100 characters each.',
      });
    });

    it('should split sample phrases by line and drop blank ones', () => {
      expect(parseExamples(' first \n\nsecond\n')).toEqual(['first', 'second']);
    });

    it('should need a version for every Automated Reasoning row', () => {
      // Arrange
      const values = {
        ...defaultGuardrailValues(),
        automatedReasoningEnabled: true,
        reasoningPolicies: [{ policyId: 'pol123abc456', versionArn: '' }],
      };

      // Act
      const errors = validateReasoning(values);

      // Assert
      expect(errors.rows).toEqual([{ policy: undefined, version: 'Choose a policy version.' }]);
      expect(isStepValid(GUARDRAIL_STEP.automatedReasoning, values)).toBe(false);
    });

    it('should accept a grounding threshold of 0.99 and refuse 1', () => {
      const values = { ...defaultGuardrailValues(), groundingEnabled: true };
      const step = GUARDRAIL_STEP.contextualGrounding;
      expect(isStepValid(step, { ...values, groundingThreshold: '0.99' })).toBe(true);
      expect(isStepValid(step, { ...values, groundingThreshold: '1' })).toBe(false);
    });
  });
});
