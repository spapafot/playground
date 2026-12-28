import { describe, expect, it } from 'vitest';

import {
  changedPromptFields,
  hasPromptErrors,
  toTestRequest,
  validatePromptForm,
  validatePromptName,
  valuesFromPrompt,
  variablesIn,
  promptParts,
  withCachedPart,
} from './prompt-form';
import { emptyPrompt, MODEL_ID, NO_TOOLS, prompt, WEATHER_TOOL } from './prompt-test-data';

const TOOLS = { tools: [WEATHER_TOOL], toolChoice: { type: 'auto' as const } };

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

  it('should take a name of up to 50 characters', () => {
    expect(validatePromptName('a'.repeat(50))).toBeUndefined();
    expect(validatePromptName('a'.repeat(51))).toBeDefined();
  });

  describe('changedPromptFields', () => {
    it('should be empty when nothing changed', () => {
      expect(changedPromptFields(prompt(), valuesFromPrompt(prompt()))).toEqual({});
    });

    it('should hold every setting when one changed, with null for one that was cleared', () => {
      // Arrange
      const opened = prompt({ additionalModelRequestFields: { topK: 1 }, stopSequences: ['END'] });

      // Act
      const changes = changedPromptFields(opened, {
        ...valuesFromPrompt(opened),
        temperature: '',
        topP: '0.8',
        additionalFields: ' ',
      });

      // Assert
      expect(changes).toEqual({
        settings: {
          modelId: MODEL_ID,
          agentArn: null,
          temperature: null,
          topP: 0.8,
          maxTokens: 300,
          stopSequences: ['END'],
          additionalModelRequestFields: null,
        },
      });
    });

    it('should ignore another layout of the same additional fields', () => {
      // Arrange
      const opened = prompt({ additionalModelRequestFields: { topK: 1 } });
      const values = { ...valuesFromPrompt(opened), additionalFields: '{"topK":1}' };

      // Assert
      expect(changedPromptFields(opened, values)).toEqual({});
    });

    it('should hold the tools and the prompt caching on their own', () => {
      // Arrange
      const values = valuesFromPrompt(prompt());

      // Assert
      expect(changedPromptFields(prompt(), { ...values, toolConfiguration: TOOLS })).toEqual({
        toolConfiguration: TOOLS,
      });
      expect(changedPromptFields(prompt(), { ...values, caching: 'MESSAGES' })).toEqual({
        caching: 'MESSAGES',
      });
    });
  });

  describe('withCachedPart', () => {
    it('should bring the tools back when they were removed elsewhere and are cached here', () => {
      // Arrange
      const values = {
        ...valuesFromPrompt(prompt({ toolConfiguration: TOOLS })),
        caching: 'TOOLS' as const,
      };

      // Act
      const changes = withCachedPart({ caching: 'TOOLS' }, values, promptParts(prompt()));

      // Assert
      expect(changes).toEqual({ caching: 'TOOLS', toolConfiguration: TOOLS });
    });

    it('should turn the caching off again when it needs the system prompt that was removed here', () => {
      // Arrange
      const values = valuesFromPrompt(prompt());
      const template = { system: '', messages: values.messages };
      const stored = {
        ...promptParts(prompt({ caching: 'SYSTEM' })),
        template: { ...template, system: 'Be brief' },
      };

      // Assert
      expect(withCachedPart({ template }, values, stored)).toEqual({ template, caching: 'NONE' });
    });

    it('should leave changes alone that fit to what is stored', () => {
      // Arrange
      const values = valuesFromPrompt(prompt());

      // Assert
      expect(
        withCachedPart(
          { caching: 'TOOLS' },
          values,
          promptParts(prompt({ toolConfiguration: TOOLS })),
        ),
      ).toEqual({ caching: 'TOOLS' });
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

    it.each([
      ['TOOLS', /The prompt has no tools/],
      ['SYSTEM', /The prompt has no system instructions/],
    ] as const)('should refuse to cache %s that the prompt does not have', (caching, message) => {
      // Arrange
      const values = { ...valuesFromPrompt(prompt()), caching };

      // Assert
      expect(validatePromptForm(values, prompt()).caching).toMatch(message);
      expect(validatePromptForm(values, prompt({ caching })).caching).toBeUndefined();
    });

    it('should refuse to take the last tool away while only the tools are cached', () => {
      // Arrange
      const opened = prompt({ toolConfiguration: TOOLS, caching: 'TOOLS' });
      const values = { ...valuesFromPrompt(opened), toolConfiguration: NO_TOOLS };

      // Assert
      expect(validatePromptForm(values, opened).caching).toMatch(/The prompt has no tools/);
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
    const request = toTestRequest(
      values,
      new Map([
        ['topic', 'cost is $& high'],
        ['language', 'Greek'],
      ]),
    );

    // Assert
    expect(request).toEqual({
      modelId: MODEL_ID,
      system: 'Answer in Greek',
      messages: [{ role: 'user', text: 'Summarize cost is $& high' }],
      inferenceConfig: { temperature: 0.5, topP: undefined, maxTokens: 300, stopSequences: [] },
      additionalModelRequestFields: undefined,
      toolConfiguration: undefined,
      caching: undefined,
    });
  });
});
