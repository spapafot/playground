import { describe, expect, it } from 'vitest';

import { guardrail } from '../safeguards-test-data';
import {
  changedGuardrailFields,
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

  describe('changedGuardrailFields', () => {
    const draft = guardrail({
      contentFilters: [
        { type: 'HATE', inputStrength: 'NONE', outputStrength: 'NONE' },
        { type: 'VIOLENCE', inputStrength: 'HIGH', outputStrength: 'HIGH' },
      ],
      regexes: [{ name: 'order ', pattern: 'ORD', action: 'BLOCK', description: null }],
      contextualGrounding: { groundingThreshold: 0.7, relevanceThreshold: null },
    });
    const opened = valuesFromGuardrail(draft);

    it('should be empty for an unchanged draft', () => {
      expect(changedGuardrailFields(opened, valuesFromGuardrail(draft))).toEqual({});
    });

    it('should keep a stored filter without a strength next to a changed one', () => {
      // Act
      const { contentFilters } = changedGuardrailFields(opened, {
        ...opened,
        harmfulCategories: {
          ...opened.harmfulCategories,
          VIOLENCE: { input: 'LOW', output: 'HIGH' },
        },
      });

      // Assert
      expect(contentFilters).toEqual([
        { type: 'HATE', inputStrength: 'NONE', outputStrength: 'NONE' },
        { type: 'VIOLENCE', inputStrength: 'LOW', outputStrength: 'HIGH' },
      ]);
    });

    it('should clear the description and turn the grounding check off', () => {
      expect(
        changedGuardrailFields(opened, { ...opened, description: '', groundingEnabled: false }),
      ).toEqual({ description: '', contextualGrounding: null });
    });

    it('should name the stored entry of a renamed regex', () => {
      // Act
      const { regexes } = changedGuardrailFields(opened, {
        ...opened,
        regexes: opened.regexes.map((regex) => ({ ...regex, name: 'order-id' })),
      });

      // Assert
      expect(regexes).toEqual([
        {
          name: 'order-id',
          storedName: 'order ',
          pattern: 'ORD',
          action: 'BLOCK',
          description: undefined,
        },
      ]);
    });
  });

  describe('stored values that the form would refuse as new input', () => {
    const opened = valuesFromGuardrail(
      guardrail({
        words: ['twice', 'twice'],
        contextualGrounding: { groundingThreshold: 1, relevanceThreshold: 0.5 },
      }),
    );

    it('should pass as long as the user leaves them alone', () => {
      // Arrange
      const values = { ...opened, words: [...opened.words, 'new'], relevanceThreshold: '0.6' };

      // Assert
      expect(isStepValid(GUARDRAIL_STEP.wordFilters, values, opened)).toBe(true);
      expect(isStepValid(GUARDRAIL_STEP.contextualGrounding, values, opened)).toBe(true);
    });

    it('should not pass when the user adds another one', () => {
      // Arrange
      const values = { ...opened, words: [...opened.words, 'twice'], relevanceThreshold: '1' };

      // Assert
      expect(isStepValid(GUARDRAIL_STEP.wordFilters, values, opened)).toBe(false);
      expect(isStepValid(GUARDRAIL_STEP.contextualGrounding, values, opened)).toBe(false);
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
