import { describe, expect, it } from 'vitest';

import { toApiError } from '../../emulator/errors.js';
import { readBack } from './read-back.js';

describe('readBack', () => {
  it('should return what was read', async () => {
    await expect(readBack('The job was created', () => Promise.resolve('job'))).resolves.toBe(
      'job',
    );
  });

  it('should not report a failed read as a refused save', async () => {
    // Arrange
    const notFound = Object.assign(new Error('No such job'), {
      name: 'NoSuchJob',
      $metadata: { httpStatusCode: 404 },
    });

    // Act
    const error: unknown = await readBack('The job was created', () =>
      Promise.reject(notFound),
    ).catch((failure: unknown) => failure);

    // Assert
    expect(toApiError(error)).toEqual({
      status: 500,
      code: 'InternalError',
      message: 'The job was created, but it could not be read afterwards: No such job',
    });
  });
});
