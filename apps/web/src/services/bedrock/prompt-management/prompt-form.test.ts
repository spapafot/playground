import { describe, expect, it } from 'vitest';

import {
  changedPromptFields,
  hasPromptErrors,
  toTestRequest,
  validateKmsKeyArn,
  validatePromptForm,
  validatePromptName,
  valuesFromPrompt,
  variablesIn,
} from './prompt-form';
import { emptyPrompt, KMS_KEY_ARN, MODEL_ID, prompt } from './prompt-test-data';

describe('prompt form', () => {
  it('should find each variable once, also in the system prompt', () => {
    // Arrange
    const messages = [
      { role: 'user', text: '{{topic}} in {{ language }}' },
      { role: 'assistant', text: 'About {{topic}}' },
    ];

    // Assert
    expect(variablesIn({ system: 'Be {{tone}}', messages })).toEqual(['tone', 'topic', 'language']);
  });

  it.each(['', 'two words', '-start', 'a--b'])('should refuse the name "%s"', (name) => {
    expect(validatePromptName(name)).toBeDefined();
  });

  it('should take the ARN of a KMS key and no alias', () => {
    expect(validateKmsKeyArn(KMS_KEY_ARN)).toBeUndefined();
    expect(validateKmsKeyArn('alias/lc-key')).toBeDefined();
  });

  describe('changedPromptFields', () => {
    it('should be empty when nothing changed', () => {
      const values = valuesFromPrompt(prompt());

      expect(changedPromptFields(values, { ...values })).toEqual({});
    });

    it('should hold only what changed, with null for a setting that was cleared', () => {
      // Arrange
      const opened = valuesFromPrompt(prompt({ additionalModelRequestFields: { topK: 1 } }));

      // Act
      const changes = changedPromptFields(opened, {
        ...opened,
        temperature: '',
        topP: '0.8',
        additionalFields: ' ',
      });

      // Assert
      expect(changes).toEqual({
        temperature: null,
        topP: 0.8,
        additionalModelRequestFields: null,
      });
    });

    it('should ignore another layout of the same additional fields', () => {
      // Arrange
      const opened = valuesFromPrompt(prompt({ additionalModelRequestFields: { topK: 1 } }));

      // Assert
      expect(changedPromptFields(opened, { ...opened, additionalFields: '{"topK":1}' })).toEqual(
        {},
      );
    });
  });

  describe('validatePromptForm', () => {
    it('should ask for a message when the prompt has none yet', () => {
      const values = valuesFromPrompt(emptyPrompt());

      expect(validatePromptForm(values, emptyPrompt()).messages).toEqual(['Enter a message.']);
    });

    it.each([
      ['temperature', { temperature: '1.5' }],
      ['maxTokens', { maxTokens: '0' }],
      ['additionalFields', { additionalFields: '[1]' }],
      ['variables', { system: '{{two words}}' }],
    ] as const)('should refuse a wrong %s', (field, change) => {
      // Arrange
      const values = { ...valuesFromPrompt(prompt()), ...change };

      // Assert
      expect(validatePromptForm(values, prompt())[field]).toBeDefined();
    });

    it('should refuse an empty and a repeated stop sequence', () => {
      // Arrange
      const values = { ...valuesFromPrompt(prompt()), stopSequences: ['END', '', 'END'] };

      // Assert
      expect(validatePromptForm(values, prompt()).stopSequences).toEqual([
        undefined,
        'Enter a stop sequence or remove it.',
        'This stop sequence is repeated.',
      ]);
    });

    it('should accept stored values that it would refuse as new input', () => {
      // Arrange
      const stored = prompt({
        template: {
          type: 'CHAT',
          system: '',
          messages: [{ role: 'user', text: '' }],
          variables: [],
          hasOtherContent: true,
        },
        maxTokens: 0,
        stopSequences: ['END', 'END'],
      });

      // Assert
      expect(hasPromptErrors(validatePromptForm(valuesFromPrompt(stored), stored))).toBe(false);
    });
  });

  it('should fill the test values in and leave out the settings without a value', () => {
    // Arrange
    const values = { ...valuesFromPrompt(prompt()), system: 'Answer in {{language}}' };

    // Act
    const request = toTestRequest(values, { topic: 'cost is $& high', language: 'Greek' });

    // Assert
    expect(request).toEqual({
      modelId: MODEL_ID,
      system: 'Answer in Greek',
      messages: [{ role: 'user', text: 'Summarize cost is $& high' }],
      inferenceConfig: { temperature: 0.5, topP: undefined, maxTokens: 300, stopSequences: [] },
      additionalModelRequestFields: undefined,
    });
  });
});
