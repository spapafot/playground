import { describe, expect, it } from 'vitest';

import { createHarness, MODEL_ID, SKILLS } from '../harness-test-data';
import { chatConfigsFrom, chatOverrides, validateChatConfigs } from './chat-configs';

const HARNESS = createHarness({
  inference: {
    temperature: 0.5,
    topP: null,
    maxTokens: 500,
    additionalParams: { top_k: 3, label: '5', stop: ['END'] },
  },
  skills: SKILLS,
  maxTokens: 900,
});
const CONFIGS = chatConfigsFrom(HARNESS);

describe('chatOverrides', () => {
  it('should be empty while the chat is set up like the harness', () => {
    expect(chatOverrides(CONFIGS, HARNESS)).toBeUndefined();
  });

  it('should send the whole model when one of its parameters changed', () => {
    const overrides = chatOverrides({ ...CONFIGS, temperature: '', topP: '0.4' }, HARNESS);

    expect(overrides).toEqual({
      model: {
        modelId: MODEL_ID,
        temperature: undefined,
        topP: 0.4,
        maxTokens: 500,
        additionalParams: { top_k: 3, label: '5', stop: ['END'] },
      },
    });
  });

  it('should send the skills as one list and the limits one by one', () => {
    const skills = CONFIGS.skills.slice(1);

    const overrides = chatOverrides({ ...CONFIGS, skills, timeout: '60' }, HARNESS);

    expect(overrides).toEqual({ skills: SKILLS.slice(1), timeoutSeconds: 60 });
  });

  it('should leave the model alone while it is one of another provider', () => {
    const harness = createHarness({ model: { provider: 'OPENAI', modelId: 'gpt-x' } });

    const overrides = chatOverrides({ ...chatConfigsFrom(harness), temperature: '1' }, harness);

    expect(overrides).toBeUndefined();
  });
});

describe('validateChatConfigs', () => {
  it('should accept what the harness has', () => {
    const errors = validateChatConfigs(CONFIGS, HARNESS);

    expect(Object.values(errors).filter(Boolean)).toEqual([]);
  });

  it('should name each wrong value', () => {
    const errors = validateChatConfigs(
      {
        ...CONFIGS,
        temperature: '2.1',
        topP: '-1',
        modelMaxTokens: '1.5',
        parameters: [
          { key: 'top_k', value: '1' },
          { key: 'top_k', value: '2' },
          { key: ' ', value: '3' },
        ],
        maxIterations: '',
        timeout: '86401',
        maxTokens: '',
        skills: [{ uri: 'nowhere', kept: null }],
      },
      HARNESS,
    );

    const wholeNumber = 'Enter a whole number of 1 or more.';
    expect(errors).toEqual({
      temperature: 'Enter a number from 0 to 2.',
      topP: 'Enter a number from 0 to 1.',
      modelMaxTokens: wholeNumber,
      parameters: [{}, { key: 'This parameter is in the list already.' }, { key: 'Enter a name.' }],
      maxIterations: wholeNumber,
      timeout: 'Enter 86400 seconds or less.',
      maxTokens: wholeNumber,
      skills: [{ uri: 'Enter an S3 URI, such as s3://bucket/skills/my-skill/.' }],
    });
  });
});
