import { describe, expect, it } from 'vitest';
import { fromJsonText, quoteTopLevelNumbers, toJsonText } from './exact-json.js';

const TEXT = '{"id":12345678901234567890,"limits":[-9007199254740993,1.5],"max":1e+25}';

describe('exact JSON', () => {
  it('should keep every digit of a whole number on the way to the SDK and back', () => {
    // Act
    const document = fromJsonText(TEXT);

    // Assert
    expect(document).toEqual({
      id: 12345678901234567890n,
      limits: [-9007199254740993n, 1.5],
      max: 1e25,
    });
    expect(toJsonText(document)).toBe(TEXT);
  });

  it('should quote the named numbers at the top and none inside', () => {
    // Arrange
    const text = `{"createdAt":1795207991.954836130,"configuration":{"createdAt":1795207991,"id":12345678901234567890}}`;

    // Act
    const quoted = quoteTopLevelNumbers(text, ['createdAt', 'updatedAt']);

    // Assert
    expect(quoted).toBe(
      '{"createdAt":"1795207991.954836130","configuration":{"createdAt":1795207991,"id":12345678901234567890}}',
    );
  });
});
