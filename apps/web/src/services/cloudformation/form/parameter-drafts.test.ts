import { describe, expect, it } from 'vitest';

import { templateParameter, templateSummary } from '../cloudformation-test-data';
import type { StackParameter } from '../cloudformation-types';
import {
  isListType,
  type ParameterEdits,
  parameterFields,
  toParameterInputs,
  validateParameter,
} from './parameter-drafts';

const SUMMARY = templateSummary({
  parameters: [
    templateParameter('Stage', { hasDefault: true, defaultValue: 'dev' }),
    templateParameter('Password', { noEcho: true, hasDefault: true }),
    templateParameter('Capacity', { type: 'Number' }),
  ],
});
const PREVIOUS: StackParameter[] = [
  { key: 'Stage', value: 'test', resolvedValue: null },
  { key: 'Password', value: '****', resolvedValue: null },
];

function edited(value: string, usesPrevious = false): { value: string; usesPrevious: boolean } {
  return { value, usesPrevious };
}

describe('parameterFields', () => {
  it('should start with the defaults for a new stack, sorted by key', () => {
    const fields = parameterFields(SUMMARY, [], {});

    expect(fields.map(({ parameter, draft }) => [parameter.key, draft.value])).toEqual([
      ['Capacity', ''],
      ['Password', ''],
      ['Stage', 'dev'],
    ]);
  });

  it('should start with the values of the stack and never with the mask', () => {
    const [, password, stage] = parameterFields(SUMMARY, PREVIOUS, {});

    expect(stage?.draft).toEqual(edited('test'));
    expect(password?.draft).toEqual(edited('', true));
    expect(password?.isMasked).toBe(true);
  });

  it('should keep a value hidden when only the stack has it as NoEcho', () => {
    const summary = templateSummary({ parameters: [templateParameter('Password')] });

    expect(parameterFields(summary, PREVIOUS, {})[0]?.isMasked).toBe(true);
  });
});

describe('toParameterInputs', () => {
  it('should send only the keys of what the user left as it is', () => {
    const edits: ParameterEdits = { Capacity: edited('3') };

    expect(toParameterInputs(parameterFields(SUMMARY, PREVIOUS, edits))).toEqual([
      { key: 'Capacity', value: '3' },
      { key: 'Password' },
      { key: 'Stage' },
    ]);
  });

  it('should send a new NoEcho value', () => {
    const edits: ParameterEdits = { Password: edited('new-secret'), Capacity: edited('3') };

    expect(toParameterInputs(parameterFields(SUMMARY, PREVIOUS, edits))).toContainEqual({
      key: 'Password',
      value: 'new-secret',
    });
  });

  it('should leave out a NoEcho parameter that gets the default of the template', () => {
    const edits: ParameterEdits = { Capacity: edited('3') };

    expect(toParameterInputs(parameterFields(SUMMARY, [], edits))).toEqual([
      { key: 'Capacity', value: '3' },
      { key: 'Stage', value: 'dev' },
    ]);
  });
});

describe('validateParameter', () => {
  function validate(change: Parameters<typeof templateParameter>[1], value: string) {
    const summary = templateSummary({ parameters: [templateParameter('Any', change)] });
    const [field] = parameterFields(summary, [], { Any: edited(value) });
    return field && validateParameter(field);
  }

  it.each([
    ['a text that may be empty', {}, '', null],
    ['a number', { type: 'Number' }, '12.5', null],
    ['no number', { type: 'Number' }, 'many', 'Enter a number.'],
    ['an empty number', { type: 'Number' }, '', 'Enter a value.'],
    ['an empty secret without a default', { noEcho: true }, '', 'Enter a value.'],
    ['an empty secret with a default', { noEcho: true, hasDefault: true }, '', null],
    ['no choice', { allowedValues: ['a', 'b'] }, '', 'Choose a value.'],
    ['too long a value', {}, 'x'.repeat(4097), 'A value can have up to 4096 characters.'],
  ])('should check %s', (_case, change, value, error) => {
    expect(validate(change, value)).toBe(error);
  });

  it('should take the previous value whatever it is', () => {
    const summary = templateSummary({
      parameters: [templateParameter('Stage', { type: 'Number' })],
    });
    const [field] = parameterFields(summary, PREVIOUS, {});

    expect(field && validateParameter(field)).toBeNull();
  });
});

describe('isListType', () => {
  it.each([
    ['CommaDelimitedList', true],
    ['List<Number>', true],
    ['List<AWS::EC2::Subnet::Id>', true],
    ['AWS::SSM::Parameter::Value<List<String>>', true],
    ['AWS::SSM::Parameter::Value<String>', false],
    ['String', false],
  ])('should tell that %s is a list: %s', (type, expected) => {
    expect(isListType(type)).toBe(expected);
  });
});
