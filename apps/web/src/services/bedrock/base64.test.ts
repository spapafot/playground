import { describe, expect, it } from 'vitest';

import { encodeBase64 } from './base64';

describe('base64', () => {
  it('should encode bytes larger than one chunk as base64', () => {
    // Arrange
    const bytes = new Uint8Array(70_000).map((_value, index) => index % 256);

    // Act
    const encoded = encodeBase64(bytes);

    // Assert
    expect(Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0))).toEqual(bytes);
  });
});
