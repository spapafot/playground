import { describe, expect, it } from 'vitest';

import { errorsOfChanges } from './errors-of-changes';

describe('errorsOfChanges', () => {
  it('should leave out the error of a stored value that the user did not touch', () => {
    const errors = { subject: 'Too long.', message: 'Too short.' };

    expect(
      errorsOfChanges(
        errors,
        { subject: 'stored', message: 'stored' },
        { subject: 'stored', message: 'new' },
      ),
    ).toEqual({ message: 'Too short.' });
  });
});
