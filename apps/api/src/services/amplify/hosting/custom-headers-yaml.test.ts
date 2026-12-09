import { describe, expect, it } from 'vitest';
import { renderCustomHeadersYaml } from './custom-headers-yaml.js';

describe('renderCustomHeadersYaml', () => {
  it('should render the stored JSON rules as customHttp.yml with quoted values', () => {
    // Arrange
    const stored = JSON.stringify([
      {
        pattern: '**/*',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          { key: 'X-Note', value: "it's: #fine" },
        ],
      },
      { pattern: '*.js', headers: [] },
    ]);

    // Act
    const yaml = renderCustomHeadersYaml(stored);

    // Assert
    expect(yaml).toBe(
      [
        'customHeaders:',
        "  - pattern: '**/*'",
        '    headers:',
        "      - key: 'Strict-Transport-Security'",
        "        value: 'max-age=31536000; includeSubDomains'",
        "      - key: 'X-Note'",
        "        value: 'it''s: #fine'",
        "  - pattern: '*.js'",
        '    headers: []',
        '',
      ].join('\n'),
    );
  });

  it('should render rules wrapped in a customHeaders key the same way', () => {
    const stored = JSON.stringify({
      customHeaders: [{ pattern: '*', headers: [{ key: 'X-A', value: '1' }] }],
    });

    expect(renderCustomHeadersYaml(stored)).toBe(
      "customHeaders:\n  - pattern: '*'\n    headers:\n      - key: 'X-A'\n        value: '1'\n",
    );
  });

  it('should use a double-quoted scalar for a value with a control character', () => {
    const stored = JSON.stringify([{ pattern: '*', headers: [{ key: 'X-A', value: 'a\tb' }] }]);

    expect(renderCustomHeadersYaml(stored)).toContain('value: "a\\tb"');
  });

  it('should return text the emulator could not parse as it was stored', () => {
    expect(renderCustomHeadersYaml('not: [valid')).toBe('not: [valid');
    expect(renderCustomHeadersYaml('foo: bar\n')).toBe('foo: bar\n');
    expect(renderCustomHeadersYaml('{"other": true}')).toBe('{"other": true}');
  });

  it('should return an empty text when the app has no custom headers', () => {
    expect(renderCustomHeadersYaml(undefined)).toBe('');
    expect(renderCustomHeadersYaml('')).toBe('');
    expect(renderCustomHeadersYaml('[]')).toBe('customHeaders: []\n');
  });
});
