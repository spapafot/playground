import { describe, expect, it } from 'vitest';

import { replacedValues } from '../../../utils/edited-form';
import {
  describeHarness,
  harnessChanges,
  type HarnessFormValues,
  harnessValuesFrom,
  newHarnessValues,
  reapplyHarnessEdits,
  toCreateInput,
  validateHarness,
  validateHarnessChanges,
} from './harness-form';
import { createHarness, MEMORY_ARN, MODEL_ID } from './harness-test-data';
import type { Harness } from './harness-types';

/** The form after a refused save, and what its alert names. */
function afterRefusal(opened: Harness, edited: HarnessFormValues, stored: Harness) {
  const [first, reopened] = [harnessValuesFrom(opened), harnessValuesFrom(stored)];
  const values = reapplyHarnessEdits(first, edited, reopened);
  const [before, now, shown] = [first, reopened, values].map(describeHarness);
  return { values, replaced: replacedValues(before ?? {}, now ?? {}, shown ?? {}) };
}

describe('harness form', () => {
  it('should build the request of a new harness', () => {
    const values = {
      ...newHarnessValues('role'),
      name: 'support',
      modelId: ` ${MODEL_ID} `,
      toolKeys: ['agentcore_browser:', 'agentcore_gateway:orders-a1b2c3d4e5'],
      memoryType: 'EXISTING' as const,
      memoryArn: MEMORY_ARN,
    };
    expect(toCreateInput(values)).toEqual({
      name: 'support',
      role: { mode: 'new', roleName: 'role' },
      modelId: MODEL_ID,
      systemPrompt: '',
      tools: [
        { type: 'agentcore_browser' },
        { type: 'agentcore_gateway', id: 'orders-a1b2c3d4e5' },
      ],
      memory: { type: 'EXISTING', arn: MEMORY_ARN },
      maxIterations: 75,
      timeoutSeconds: 3600,
    });
  });

  it('should name what is missing or wrong in a new harness', () => {
    const errors = validateHarness({
      ...newHarnessValues(''),
      name: 'my-harness',
      memoryType: 'EXISTING',
      maxIterations: '0',
      maxTokens: 'many',
    });
    expect(errors).toMatchObject({
      name: expect.stringContaining('Start with a letter'),
      modelId: 'Choose or enter a model.',
      memoryArn: 'Choose a memory.',
      maxIterations: 'Enter a whole number of 1 or more.',
      maxTokens: 'Enter a whole number of 1 or more.',
      timeout: undefined,
    });
  });

  it('should send nothing for a harness that was only opened', () => {
    const harness = createHarness({ model: { provider: 'OPENAI', modelId: 'gpt-5' } });
    const values = harnessValuesFrom(harness);
    expect(harnessChanges(harness, values)).toEqual({});
    expect(Object.values(validateHarnessChanges(values, values)).filter(Boolean)).toEqual([]);
  });

  it('should send single tools, and the prompt and the memory with what they replace', () => {
    const harness = createHarness();
    const values = {
      ...harnessValuesFrom(harness),
      systemPrompt: 'Mine',
      toolKeys: ['inline_function:weather', 'agentcore_code_interpreter:'],
      memoryType: 'DISABLED' as const,
    };
    expect(harnessChanges(harness, values)).toEqual({
      systemPrompt: 'Mine',
      tools: { add: [{ type: 'agentcore_code_interpreter' }], remove: ['agentcore_browser:'] },
      memory: { type: 'DISABLED' },
      loaded: { systemPrompt: 'You help.', memory: harness.memory },
    });
  });

  it('should refuse to empty a stored token limit, which the service cannot take away', () => {
    const harness = createHarness({ maxTokens: 1000 });
    const values = harnessValuesFrom(harness);
    const errors = validateHarnessChanges({ ...values, maxTokens: '' }, values);
    expect(errors.maxTokens).toBe('The maximum can be changed but not removed.');
  });

  it('should tell which model the form was opened with and name another one', () => {
    const opened = createHarness();
    const values = { ...harnessValuesFrom(opened), modelId: 'mine' };
    const stored = createHarness({ model: { provider: 'OPENAI', modelId: 'gpt-theirs' } });
    expect(harnessChanges(opened, values)).toEqual({
      modelId: 'mine',
      loaded: { model: opened.model },
    });
    expect(afterRefusal(opened, values, stored).replaced).toEqual([
      { label: 'Model', text: 'gpt-theirs (OpenAI)' },
    ]);
  });

  it("should put the user's changes on top of a harness that was changed elsewhere", () => {
    const opened = createHarness();
    const values = {
      ...harnessValuesFrom(opened),
      systemPrompt: 'Mine',
      toolKeys: ['inline_function:weather'],
    };
    const stored = createHarness({
      systemPrompt: 'Theirs',
      maxIterations: 5,
      memory: { type: 'DISABLED', arn: null },
      tools: [
        ...opened.tools,
        { key: 'agentcore_gateway:g', type: 'agentcore_gateway', name: 'g', arn: null },
      ],
    });
    const { values: reapplied, replaced } = afterRefusal(opened, values, stored);
    expect(replaced).toEqual([{ label: 'System prompt', text: 'Theirs' }]);
    expect(reapplied).toMatchObject({
      systemPrompt: 'Mine',
      maxIterations: '5',
      memoryType: 'DISABLED',
      toolKeys: ['inline_function:weather', 'agentcore_gateway:g'],
    });
  });

  it('should keep the chosen memory and name the one that was connected elsewhere', () => {
    const opened = createHarness();
    const values = { ...harnessValuesFrom(opened), memoryType: 'DISABLED' as const };
    const stored = createHarness({ memory: { type: 'EXISTING', arn: MEMORY_ARN } });
    const { values: reapplied, replaced } = afterRefusal(opened, values, stored);
    expect(replaced).toEqual([
      { label: 'Memory', text: 'Existing memory' },
      { label: 'Memory resource', text: 'notes-abcdefghij' },
    ]);
    expect(harnessChanges(stored, reapplied)).toEqual({
      memory: { type: 'DISABLED' },
      loaded: { memory: stored.memory },
    });
  });
});
