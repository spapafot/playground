import { describe, expect, it } from 'vitest';

import {
  applyVariables,
  countAffectedWidgets,
  readVariables,
  resolveVariableValue,
  withVariables,
} from './dashboard-variables';
import { findVariableValues, parseVariableSearch } from './variable-search';
import {
  parseValuesText,
  validateVariableDraft,
  variableJson,
  emptyVariableDraft,
} from './variable-draft';

const lambdaWidget = {
  type: 'metric',
  properties: {
    region: 'us-east-1',
    metrics: [
      ['AWS/Lambda', 'Invocations', 'FunctionName', 'orders', { region: 'us-east-1' }],
      ['.', 'Errors', '.', '.'],
    ],
  },
};
const textWidget = { type: 'text', properties: { markdown: 'Runbook for us-east-1' } };

function variable(raw: Record<string, unknown>) {
  const [read] = readVariables({ variables: [raw] });
  if (!read) throw new Error('Expected a variable');
  return read;
}

describe('readVariables', () => {
  it('should label property variables with the property and pattern variables by position', () => {
    // Arrange
    const otherFields = {
      variables: [
        { type: 'property', property: 'FunctionName', inputType: 'select', id: 'fn' },
        { type: 'pattern', pattern: 'us-east-1', inputType: 'radio', id: 'r', visible: false },
        'not a variable',
      ],
    };

    // Act
    const variables = readVariables(otherFields);

    // Assert
    expect(variables.map((item) => [item.id, item.label, item.visible])).toEqual([
      ['fn', 'FunctionName', true],
      ['r', '{{pattern_1}}', false],
    ]);
  });
});

describe('resolveVariableValue', () => {
  const select = variable({
    type: 'property',
    property: 'FunctionName',
    inputType: 'select',
    id: 'fn',
    defaultValue: '__FIRST',
  });
  const options = [
    { value: 'a', label: null },
    { value: 'b', label: null },
  ];

  it('should prefer the value in the page address', () => {
    expect(resolveVariableValue(select, options, 'b')).toBe('b');
  });

  it('should pick the first value for __FIRST and for a default that is not a value', () => {
    expect(resolveVariableValue(select, options, null)).toBe('a');
    expect(resolveVariableValue({ ...select, defaultValue: 'zzz' }, options, null)).toBe('a');
    expect(resolveVariableValue({ ...select, defaultValue: 'b' }, options, null)).toBe('b');
  });

  it('should leave the widgets alone for a text input without a default', () => {
    expect(
      resolveVariableValue({ ...select, inputType: 'input', defaultValue: null }, [], null),
    ).toBe(null);
  });
});

describe('applyVariables', () => {
  it('should replace a dimension value in every metric row, through the "." shorthand', () => {
    // Arrange
    const fn = variable({
      type: 'property',
      property: 'FunctionName',
      inputType: 'input',
      id: 'fn',
    });

    // Act
    const [widget] = applyVariables([lambdaWidget], [fn], new Map([['fn', 'payments']]));

    // Assert
    expect(widget).toEqual({
      type: 'metric',
      properties: {
        region: 'us-east-1',
        metrics: [
          ['AWS/Lambda', 'Invocations', 'FunctionName', 'payments', { region: 'us-east-1' }],
          ['.', 'Errors', '.', 'payments'],
        ],
      },
    });
  });

  it('should replace a widget property at any depth', () => {
    const region = variable({ type: 'property', property: 'region', inputType: 'input', id: 'r' });

    const [widget] = applyVariables([lambdaWidget], [region], new Map([['r', 'eu-west-1']]));

    expect(JSON.stringify(widget)).not.toContain('us-east-1');
    expect(JSON.stringify(widget).match(/eu-west-1/g)).toHaveLength(2);
  });

  it('should replace what a pattern matches in any text and skip an invalid pattern', () => {
    const pattern = variable({
      type: 'pattern',
      pattern: 'us-east-\\d',
      inputType: 'input',
      id: 'p',
    });
    const broken = variable({ type: 'pattern', pattern: '([', inputType: 'input', id: 'x' });

    const [widget] = applyVariables(
      [textWidget],
      [pattern, broken],
      new Map([
        ['p', 'eu-west-1'],
        ['x', 'anything'],
      ]),
    );

    expect(widget).toEqual({ type: 'text', properties: { markdown: 'Runbook for eu-west-1' } });
  });

  it('should count the widgets a variable changes', () => {
    const fn = variable({
      type: 'property',
      property: 'FunctionName',
      inputType: 'input',
      id: 'fn',
    });

    expect(countAffectedWidgets([lambdaWidget, textWidget], fn)).toBe(1);
  });
});

describe('variable search', () => {
  const metrics = [
    {
      namespace: 'AWS/Lambda',
      metricName: 'Duration',
      dimensions: [{ name: 'FunctionName', value: 'b' }],
    },
    {
      namespace: 'AWS/Lambda',
      metricName: 'Duration',
      dimensions: [{ name: 'FunctionName', value: 'a' }],
    },
    {
      namespace: 'AWS/Lambda',
      metricName: 'Duration',
      dimensions: [
        { name: 'FunctionName', value: 'c' },
        { name: 'Resource', value: 'c' },
      ],
    },
    {
      namespace: 'AWS/Lambda',
      metricName: 'Errors',
      dimensions: [{ name: 'FunctionName', value: 'd' }],
    },
  ];

  it('should find the values of a dimension among metrics with exactly the schema, sorted', () => {
    const search = parseVariableSearch('{AWS/Lambda,FunctionName} MetricName="Duration"');

    expect(search && findVariableValues(search, 'FunctionName', metrics)).toEqual(['a', 'b']);
  });

  it('should refuse a schema without a namespace', () => {
    expect(parseVariableSearch('{} MetricName="Duration"')).toBeNull();
  });
});

describe('variable drafts', () => {
  it('should read custom values with optional labels', () => {
    expect(parseValuesText('us-east-1, N. Virginia\n\nus-west-2')).toEqual([
      { value: 'us-east-1', label: 'N. Virginia' },
      { value: 'us-west-2', label: null },
    ]);
  });

  it('should ask for values, a valid name and a default among the values', () => {
    const draft = { ...emptyVariableDraft(), property: 'FunctionName', id: 'bad id!' };

    expect(validateVariableDraft(draft, [])).toEqual({
      valuesText: 'Enter at least one value.',
      id: 'Use up to 32 letters, numbers, hyphens and underscores.',
    });
    expect(
      validateVariableDraft({ ...draft, id: '', valuesText: 'a', defaultValue: 'b' }, []),
    ).toEqual({ defaultValue: 'Enter one of the values, or leave it empty for the first one.' });
  });

  it('should keep unknown fields and name the variable after its property', () => {
    const draft = {
      ...emptyVariableDraft(),
      property: 'FunctionName',
      source: 'search' as const,
      search: '{AWS/Lambda,FunctionName} MetricName="Duration"',
      populateFrom: 'FunctionName',
    };

    const json = variableJson(draft, ['FunctionName'], { values: [{ value: 'x' }], extra: 1 });

    expect(json).toEqual({
      type: 'property',
      property: 'FunctionName',
      inputType: 'select',
      id: 'FunctionName_2',
      visible: true,
      search: '{AWS/Lambda,FunctionName} MetricName="Duration"',
      populateFrom: 'FunctionName',
      extra: 1,
    });
  });

  it('should drop the variables field when the last variable goes', () => {
    expect(withVariables({ start: '-PT3H', variables: [{}] }, [])).toEqual({ start: '-PT3H' });
  });
});
