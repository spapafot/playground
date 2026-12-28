import { describe, expect, it } from 'vitest';

import { formatInferenceParams, parseInferenceSettings } from './inference-settings';

describe('parseInferenceSettings', () => {
  it('should read the four settings that the dialog has rows for', () => {
    const inferenceConfig = { maxTokens: 512, stopSequences: ['END'], temperature: 0, topP: 0.9 };

    expect(parseInferenceSettings(JSON.stringify({ inferenceConfig }))).toEqual(inferenceConfig);
  });

  it.each([
    ['fields of the model beside them', '{"inferenceConfig":{},"additionalModelRequestFields":{}}'],
    ['settings under other names', '{"max_new_tokens":512}'],
    ['another name between them', '{"inferenceConfig":{"max_new_tokens":512}}'],
    ['a name that every object has', '{"inferenceConfig":{"toString":1}}'],
    ['a stop sequence that is no list', '{"inferenceConfig":{"stopSequences":"END"}}'],
    ['a stop sequence that is no text', '{"inferenceConfig":{"stopSequences":[1]}}'],
    ['a number as a text', '{"inferenceConfig":{"temperature":"0.5"}}'],
    ['a setting without a value', '{"inferenceConfig":{"topP":null}}'],
    ['settings that are a list', '{"inferenceConfig":[]}'],
    ['no object', 'null'],
    ['no JSON', 'maxTokens=512'],
  ])('should leave %s to the JSON view', (_case, inferenceParams) => {
    expect(parseInferenceSettings(inferenceParams)).toBeNull();
  });
});

describe('formatInferenceParams', () => {
  it('should break the lines of JSON and leave another text alone', () => {
    expect(formatInferenceParams('{"top_k":5}')).toBe('{\n  "top_k": 5\n}');
    expect(formatInferenceParams('top_k=5')).toBe('top_k=5');
  });
});
