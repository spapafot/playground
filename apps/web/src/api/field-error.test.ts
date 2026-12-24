import { describe, expect, it } from 'vitest';

import { ApiError } from './client';
import { fieldErrorOf } from './field-error';

const MESSAGE = 'name: Too short; key.body: Enter one PEM block.';

describe('fieldErrorOf', () => {
  it('should give the message of the field without its path', () => {
    // Arrange
    const error = new ApiError(400, 'VALIDATION_ERROR', MESSAGE);

    // Act
    const messages = ['name', 'key.body', 'body'].map((path) => fieldErrorOf(error, path));

    // Assert
    expect(messages).toEqual(['Too short', 'Enter one PEM block.', undefined]);
  });

  it('should leave errors that are no validation errors to the caller', () => {
    // Act
    const message = fieldErrorOf(new ApiError(409, 'Conflict', MESSAGE), 'name');

    // Assert
    expect(message).toBeUndefined();
  });
});
