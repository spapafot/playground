import { describe, expect, it } from 'vitest';

import { errorsOfEdits } from './edit-errors';

interface Values {
  name: string;
  target: string;
  rows: string[];
}

interface Errors {
  name?: string;
  target?: string;
  rowErrors: (string | undefined)[];
}

function validate({ name, target, rows }: Values): Errors {
  return {
    name: name ? undefined : 'Enter a name.',
    target: target.includes('$') ? 'Enter a function.' : undefined,
    rowErrors: rows.map((row) => (row ? undefined : 'Enter a value.')),
  };
}

const FIELDS = { rowErrors: 'rows' } as const;
const opened: Values = { name: 'check', target: '${stageVariables.fn}', rows: ['a', ''] };

describe('errorsOfEdits', () => {
  it('should leave out the errors of what was stored that way', () => {
    // Act
    const errors = errorsOfEdits(validate, opened, { ...opened, name: 'renamed' }, FIELDS);

    // Assert
    expect(errors).toEqual({ name: undefined, target: undefined, rowErrors: [] });
  });

  it('should keep the errors of a changed value, also when it had the same one before', () => {
    // Act
    const errors = errorsOfEdits(
      validate,
      opened,
      { name: '', target: '${stageVariables.other}', rows: ['', ''] },
      FIELDS,
    );

    // Assert
    expect(errors).toEqual({
      name: 'Enter a name.',
      target: 'Enter a function.',
      rowErrors: ['Enter a value.', 'Enter a value.'],
    });
  });
});
