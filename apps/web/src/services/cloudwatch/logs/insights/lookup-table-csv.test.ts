import { describe, expect, it } from 'vitest';

import {
  lookupCommand,
  parseCsv,
  validateLookupTableCsv,
  validateLookupTableName,
  withLookupCommand,
} from './lookup-table-csv';

describe('parseCsv', () => {
  it('should read quoted values with commas, quotes and line breaks', () => {
    // Arrange
    const text = 'code,"label, long"\r\nc1,"say ""hi"""\nc2,"two\nlines"\n';

    // Act
    const result = parseCsv(text);

    // Assert
    expect(result).toEqual({
      rows: [
        ['code', 'label, long'],
        ['c1', 'say "hi"'],
        ['c2', 'two\nlines'],
      ],
    });
  });

  it('should report a quoted value that is not closed', () => {
    // Act
    const result = parseCsv('a,b\n"1,2\n');

    // Assert
    expect(result).toEqual({ error: expect.stringContaining('A quoted value is not closed') });
  });
});

describe('validateLookupTableCsv', () => {
  it.each([
    ['empty content', ' \n', 'Enter the CSV content, with a header row first.'],
    ['a column named twice', 'a,b,a\n1,2,3', 'The header row names the column "a" twice.'],
    ['a short row', 'a,b\n1,2\n3\n', 'Row 3 has 1 value, but the header row names 2 columns.'],
  ])('should refuse %s', (_case, text, message) => {
    // Act
    const error = validateLookupTableCsv(text);

    // Assert
    expect(error).toBe(message);
  });

  it('should accept a header row without records', () => {
    // Act
    const error = validateLookupTableCsv('code,label');

    // Assert
    expect(error).toBeNull();
  });
});

describe('validateLookupTableName', () => {
  it('should accept letters, numbers and underscores only', () => {
    // Act
    const errors = ['error_codes_2', 'error-codes', ''].map(validateLookupTableName);

    // Assert
    expect(errors).toEqual([
      null,
      'The name can have up to 256 letters, numbers and underscores.',
      'Enter a table name.',
    ]);
  });
});

describe('lookupCommand', () => {
  it('should join on the first column and output the others', () => {
    // Act
    const command = lookupCommand('codes', ['code', 'label', 'team name']);

    // Assert
    expect(command).toBe('| lookup codes code OUTPUT label, `team name`');
  });

  it('should add the command on a line of its own', () => {
    // Act
    const query = withLookupCommand('fields code\n', lookupCommand('codes', ['code']));

    // Assert
    expect(query).toBe('fields code\n| lookup codes code');
  });
});
