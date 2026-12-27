import { describe, expect, it } from 'vitest';

import { dataSource, DS_ID, emptyIngestionJob, ingestionJob } from './knowledge-bases-test-data';
import { toEmptySync, toSyncFailure } from './sync-failures';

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

describe('toEmptySync', () => {
  const EMPTY_SYNC = emptyIngestionJob(2);

  it('should name the data source and count the deleted documents', () => {
    expect(toEmptySync(dataSource(), EMPTY_SYNC)).toEqual({
      dataSourceId: DS_ID,
      dataSourceName: 'lc-kb-data-source',
      deletedCount: 2,
    });
  });

  it.each([
    ['without a sync', dataSource(), null],
    ['when the sync found files', dataSource(), ingestionJob()],
    ['while the sync runs', dataSource(), { ...EMPTY_SYNC, status: 'IN_PROGRESS' }],
    ['when the sync failed', dataSource(), { ...EMPTY_SYNC, status: 'FAILED' }],
    ['for a data source without a location', dataSource({ s3Uri: null }), EMPTY_SYNC],
  ])('should be null %s', (_case, source, latestSync) => {
    expect(toEmptySync(source, latestSync)).toBeNull();
  });
});
