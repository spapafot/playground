import { describe, expect, it } from 'vitest';
import {
  type IngestionJobDto,
  parseS3Uri,
  summarizeSyncs,
  toDataSourceDto,
  toS3Uri,
} from './knowledge-bases-service.js';

function job(startedAt: string | null, failureReasons: string[] = []): IngestionJobDto {
  return {
    id: 'JOB1234567',
    knowledgeBaseId: 'KB12345678',
    dataSourceId: 'DS12345678',
    description: null,
    status: 'COMPLETE',
    startedAt,
    updatedAt: startedAt,
    failureReasons,
    statistics: null,
  };
}

describe('knowledge bases service mappers', () => {
  describe('parseS3Uri', () => {
    it('should split the URI into the bucket ARN and the path as prefix', () => {
      expect(parseS3Uri('s3://lc-docs/docs/hr/')).toEqual({
        bucketArn: 'arn:aws:s3:::lc-docs',
        prefix: 'docs/hr/',
      });
    });

    it.each(['s3://lc-docs', 's3://lc-docs/'])('should give no prefix for %s', (uri) => {
      expect(parseS3Uri(uri)).toEqual({ bucketArn: 'arn:aws:s3:::lc-docs', prefix: null });
    });
  });

  describe('toS3Uri', () => {
    it('should build the URI from the bucket ARN and the first prefix', () => {
      expect(toS3Uri('arn:aws:s3:::lc-docs', 'docs/')).toBe('s3://lc-docs/docs/');
      expect(toS3Uri('arn:aws:s3:::lc-docs', undefined)).toBe('s3://lc-docs/');
    });

    it('should return null without an S3 bucket ARN', () => {
      expect(toS3Uri(undefined, undefined)).toBeNull();
      expect(toS3Uri('not-an-arn', 'docs/')).toBeNull();
    });
  });

  describe('summarizeSyncs', () => {
    it('should take the latest start time and add up the warnings', () => {
      expect(
        summarizeSyncs([
          job('2026-11-20T10:00:00.000Z', ['a']),
          job('2026-11-20T11:00:00.000Z', ['b', 'c']),
        ]),
      ).toEqual({ lastSyncedAt: '2026-11-20T11:00:00.000Z', lastSyncWarningCount: 3 });
    });

    it('should report nothing before the first sync', () => {
      expect(summarizeSyncs([])).toEqual({ lastSyncedAt: null, lastSyncWarningCount: null });
    });
  });

  describe('toDataSourceDto', () => {
    it('should map a data source without an S3 configuration', () => {
      expect(
        toDataSourceDto({
          knowledgeBaseId: 'KB12345678',
          dataSourceId: 'DS12345678',
          name: 'custom',
          status: 'AVAILABLE',
          dataSourceConfiguration: { type: 'CUSTOM' },
          createdAt: undefined,
          updatedAt: undefined,
        }),
      ).toEqual({
        id: 'DS12345678',
        knowledgeBaseId: 'KB12345678',
        name: 'custom',
        description: null,
        status: 'AVAILABLE',
        type: 'CUSTOM',
        s3Uri: null,
        bucketOwnerAccountId: null,
        dataDeletionPolicy: null,
        chunking: null,
        parsing: null,
        kmsKeyArn: null,
        createdAt: null,
        updatedAt: null,
        failureReasons: [],
      });
    });
  });
});
