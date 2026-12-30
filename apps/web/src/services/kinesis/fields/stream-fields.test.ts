import { describe, expect, it } from 'vitest';

import { DEFAULT_ESTIMATE, estimateShards } from './shard-estimate';
import {
  findNameError,
  findRecordSizeError,
  findShardCountError,
  shardRangeOfNewStream,
  shardRangeOfStream,
} from './stream-rules';

describe('estimateShards', () => {
  it.each([
    { recordsPerSecond: '1', averageSizeKib: '1024', consumers: '1', shards: 1 },
    // 5,000 records of 1 KiB are 4.9 MiB, but a shard takes only 1,000 records
    { recordsPerSecond: '5000', averageSizeKib: '1', consumers: '1', shards: 5 },
    { recordsPerSecond: '10', averageSizeKib: '256', consumers: '1', shards: 3 },
    // 4 MiB written are 20 MiB read by five consumers, at 2 MiB per shard
    { recordsPerSecond: '4', averageSizeKib: '1024', consumers: '5', shards: 10 },
  ])('should need $shards shards for $recordsPerSecond x $averageSizeKib KiB', (example) => {
    const { shards, ...draft } = example;

    expect(estimateShards(draft).shards).toBe(shards);
  });

  it('should name the field that is not valid and estimate nothing', () => {
    const estimate = estimateShards({ ...DEFAULT_ESTIMATE, averageSizeKib: '1025' });

    expect(estimate.errors).toEqual({ averageSizeKib: 'Enter a whole number from 1 to 1024.' });
    expect(estimate.shards).toBeUndefined();
  });
});

describe('the rules of a stream', () => {
  it('should take a name of 128 characters and refuse a longer one or other characters', () => {
    expect(findNameError('a'.repeat(128), 'data stream')).toBeUndefined();
    expect(findNameError('a'.repeat(129), 'data stream')).toMatch(/up to 128 characters/);
    expect(findNameError('my stream', 'data stream')).toMatch(/Use only letters/);
    expect(findNameError('', 'data stream')).toBe('Enter a name for the data stream.');
  });

  it('should take a record size from 1024 to 10240', () => {
    expect(findRecordSizeError('1024')).toBeUndefined();
    expect(findRecordSizeError('10240')).toBeUndefined();
    expect(findRecordSizeError('1023')).toMatch(/1024 to 10240/);
    expect(findRecordSizeError('')).toMatch(/1024 to 10240/);
  });

  it('should limit a new stream to what is left of the quota', () => {
    const range = shardRangeOfNewStream({ shardLimit: 1000, openShardCount: 990 });

    expect(range).toEqual({ min: 1, max: 10, quota: 1000 });
    expect(findShardCountError('11', range)).toBe('Enter a whole number from 1 to 10.');
  });

  it('should say that no shard is left when the quota is used up', () => {
    const range = shardRangeOfNewStream({ shardLimit: 1000, openShardCount: 1000 });

    expect(findShardCountError('1', range)).toMatch(/no shards left/);
  });

  it('should let a stream double or halve its shards within the quota', () => {
    const limits = { shardLimit: 1000, openShardCount: 996 };

    expect(shardRangeOfStream({ openShardCount: 5 }, limits)).toMatchObject({ min: 3, max: 9 });
    expect(shardRangeOfStream({ openShardCount: 5 }, undefined)).toMatchObject({ max: 10 });
  });
});
