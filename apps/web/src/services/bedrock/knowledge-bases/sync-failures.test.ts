import { describe, expect, it } from 'vitest';

import { ingestionJob } from './knowledge-bases-test-data';
import { toSyncFailure } from './sync-failures';

const DATA_SOURCE = { id: 'DS1', name: 'docs' };

describe('toSyncFailure', () => {
  it('should be null without a sync or without failed files', () => {
    const { statistics } = ingestionJob();

    expect(toSyncFailure(DATA_SOURCE, null)).toBeNull();
    expect(
      toSyncFailure(
        DATA_SOURCE,
        ingestionJob({
          failureReasons: ['A metadata file was ignored.'],
          statistics: statistics && { ...statistics, documentsFailed: 0 },
        }),
      ),
    ).toBeNull();
  });

  it('should show three reasons and count the others', () => {
    const failure = toSyncFailure(
      DATA_SOURCE,
      ingestionJob({ failureReasons: ['One.', 'Two.', 'Three.', 'Four.', 'Five.'] }),
    );

    expect(failure?.reasons).toBe('One. Two. Three. And 2 more, see the warnings.');
  });
});
