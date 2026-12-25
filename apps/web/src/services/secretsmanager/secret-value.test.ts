import { describe, expect, it } from 'vitest';

import {
  draftFromSecretString,
  emptySecretValueDraft,
  formatJsonForDisplay,
  parseKeyValueRows,
  rowsToPlaintext,
  secretStringFromDraft,
  switchSecretValueTab,
  validateKeyValueRows,
  validateSecretValueDraft,
} from './secret-value';

describe('secret value conversions', () => {
  it('should store rows as compact JSON and show them indented', () => {
    // Arrange
    const rows = [
      { key: 'user', value: 'admin' },
      { key: 'token', value: 'x' },
    ];

    // Act
    const stored = secretStringFromDraft({ tab: 'key-value', rows, plaintext: '' });

    // Assert
    expect(stored).toBe('{"user":"admin","token":"x"}');
    expect(rowsToPlaintext(rows)).toBe('{\n  "user": "admin",\n  "token": "x"\n}');
  });

  it('should show the console template for one empty row', () => {
    expect(rowsToPlaintext([{ key: '', value: '' }])).toBe('{\n  "": ""\n}');
  });

  it.each(['plain text', '[1,2]', '{"nested":{"a":"b"}}', '{"port":5432}', 'null'])(
    'should not read %s as rows',
    (text) => {
      expect(parseKeyValueRows(text)).toBeNull();
    },
  );

  it('should store plaintext exactly as typed', () => {
    // Act
    const stored = secretStringFromDraft({ tab: 'plaintext', rows: [], plaintext: ' raw\n' });

    // Assert
    expect(stored).toBe(' raw\n');
  });

  it('should open an existing flat object on Key/value and anything else on Plaintext', () => {
    expect(draftFromSecretString('{"a":"1"}')).toMatchObject({
      tab: 'key-value',
      rows: [{ key: 'a', value: '1' }],
    });
    expect(draftFromSecretString('{"port":5432}')).toEqual({
      tab: 'plaintext',
      rows: [],
      plaintext: '{"port":5432}',
    });
  });

  it('should keep text that is not rows on Plaintext when switching tabs', () => {
    // Arrange
    const draft = {
      tab: 'plaintext' as const,
      rows: [{ key: 'old', value: 'v' }],
      plaintext: 'abc',
    };

    // Act
    const switched = switchSecretValueTab(draft, 'key-value');

    // Assert
    expect(switched).toBeNull();
  });

  it('should refuse to switch rows with a repeated key to Plaintext, which keeps one value', () => {
    // Arrange
    const rows = [
      { key: 'user', value: 'alice' },
      { key: 'user', value: 'bob' },
    ];

    // Act
    const switched = switchSecretValueTab({ tab: 'key-value', rows, plaintext: '' }, 'plaintext');

    // Assert
    expect(switched).toBeNull();
  });

  it('should turn JSON text into rows, and empty text into one empty row', () => {
    expect(
      switchSecretValueTab({ tab: 'plaintext', rows: [], plaintext: '{"k":"v"}' }, 'key-value'),
    ).toMatchObject({ tab: 'key-value', rows: [{ key: 'k', value: 'v' }] });
    expect(
      switchSecretValueTab({ tab: 'plaintext', rows: [], plaintext: '' }, 'key-value'),
    ).toMatchObject({ rows: [{ key: '', value: '' }] });
  });

  it('should format JSON for display and leave other text alone', () => {
    expect(formatJsonForDisplay('{"a":1}')).toBe('{\n  "a": 1\n}');
    expect(formatJsonForDisplay('not json')).toBe('not json');
  });

  it('should keep every digit of a stored number when the secret is shown as plaintext', () => {
    // Arrange
    const plaintext = '{"accountNumber":12345678901234567890}';

    // Act
    const formatted = formatJsonForDisplay(plaintext);

    // Assert
    expect(formatted).toBe('{\n  "accountNumber": 12345678901234567890\n}');
  });
});

describe('secret value validation', () => {
  it('should require keys and refuse repeated ones', () => {
    expect(
      validateKeyValueRows([
        { key: '', value: 'x' },
        { key: 'a', value: '1' },
        { key: 'a', value: '2' },
      ]),
    ).toEqual(['Enter a secret key.', null, 'Secret keys must be unique.']);
  });

  it('should refuse an empty draft on either tab', () => {
    expect(validateSecretValueDraft(emptySecretValueDraft())).toBe('Fix the secret keys.');
    expect(validateSecretValueDraft({ tab: 'key-value', rows: [], plaintext: '' })).toBe(
      'Add at least one key/value pair.',
    );
    expect(validateSecretValueDraft({ tab: 'plaintext', rows: [], plaintext: '  ' })).toBe(
      'Enter a secret value.',
    );
    expect(validateSecretValueDraft({ tab: 'plaintext', rows: [], plaintext: 'value' })).toBeNull();
  });
});
