import { describe, expect, it } from 'vitest';

import { ApiError } from '../../api/client';
import { isMissingResource } from './bedrock-errors';

describe('isMissingResource', () => {
  it('should treat a 404 and a malformed id (400 ValidationException) as missing', () => {
    // Arrange
    const notFound = new ApiError(404, 'ResourceNotFoundException', 'Not found');
    const malformed = new ApiError(400, 'ValidationException', 'Value at jobIdentifier failed');

    // Act
    const results = [isMissingResource(notFound), isMissingResource(malformed)];

    // Assert
    expect(results).toEqual([true, true]);
  });

  it('should not treat other errors as missing', () => {
    // Arrange
    const conflict = new ApiError(409, 'ConflictException', 'Exists');
    const unreachable = new ApiError(503, 'EMULATOR_UNREACHABLE', 'Down');

    // Act
    const results = [isMissingResource(conflict), isMissingResource(unreachable)];

    // Assert
    expect(results).toEqual([false, false]);
  });
});
