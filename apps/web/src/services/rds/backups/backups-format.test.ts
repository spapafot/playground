import { describe, expect, it } from 'vitest';

import {
  exportFolder,
  exportIdentifierHints,
  formatProgress,
  kmsKeyLabel,
  ownerFromArn,
  parseExportIdentifiers,
  parseExportSource,
  parseS3Uri,
  validateExportId,
} from './backups-format';
import { KMS_KEYS } from './backups-test-data';

describe('backups-format', () => {
  describe('parseS3Uri', () => {
    it('should split the bucket from the prefix without its slashes', () => {
      expect(parseS3Uri('s3://lc-bucket/exports/daily/')).toEqual({
        bucket: 'lc-bucket',
        prefix: 'exports/daily',
      });
    });

    it('should answer no prefix for a bare bucket', () => {
      expect(parseS3Uri('s3://lc-bucket/')).toEqual({ bucket: 'lc-bucket', prefix: null });
      expect(parseS3Uri('s3://lc-bucket')).toEqual({ bucket: 'lc-bucket', prefix: null });
    });

    it('should refuse anything that is not an S3 URI', () => {
      expect(parseS3Uri('lc-bucket/exports')).toBeNull();
      expect(parseS3Uri('s3://Bad_Bucket')).toBeNull();
    });
  });

  describe('parseExportSource', () => {
    it('should read the snapshot kind and name from the source ARN', () => {
      const prefix = 'arn:aws:rds:us-east-1:000000000000';
      expect(parseExportSource(`${prefix}:snapshot:lc-snap`)).toEqual({
        resource: 'snapshot',
        kind: 'instance',
        id: 'lc-snap',
      });
      expect(parseExportSource(`${prefix}:cluster-snapshot:lc-clsnap`)).toEqual({
        resource: 'snapshot',
        kind: 'cluster',
        id: 'lc-clsnap',
      });
      expect(parseExportSource(`${prefix}:cluster:lc-apg`)).toEqual({
        resource: 'database',
        kind: 'cluster',
        id: 'lc-apg',
      });
      expect(parseExportSource('not-an-arn')).toBeNull();
    });
  });

  it('should place an export in its own folder under the prefix', () => {
    expect(exportFolder({ id: 'lc-export', s3Prefix: 'exports/daily/' })).toBe(
      'exports/daily/lc-export/',
    );
    expect(exportFolder({ id: 'lc-export', s3Prefix: null })).toBe('lc-export/');
  });

  it('should split the partial export identifiers on any whitespace', () => {
    expect(parseExportIdentifiers(' postgres\n postgres.public.orders  ')).toEqual([
      'postgres',
      'postgres.public.orders',
    ]);
  });

  it.each(['mysql', 'mariadb', 'aurora-mysql'])(
    'should ask for no schema in the partial export of a %s snapshot',
    (engine) => {
      expect(exportIdentifierHints(engine).format).toBe(
        'Enter one or more databases or tables, separated by spaces, as database[.table].',
      );
    },
  );

  it.each(['postgres', 'aurora-postgresql'])(
    'should allow a schema in the partial export of a %s snapshot',
    (engine) => {
      expect(exportIdentifierHints(engine).format).toContain('as database[.schema][.table].');
    },
  );

  it('should apply the RDS identifier rules with 60 characters to export identifiers', () => {
    expect(validateExportId('lc-export-1')).toBeNull();
    expect(validateExportId('')).toBe('Enter an export identifier.');
    expect(validateExportId('1-export')).not.toBeNull();
    expect(validateExportId('lc--export')).not.toBeNull();
    expect(validateExportId(`a${'b'.repeat(60)}`)).not.toBeNull();
  });

  it('should name keys as the console does', () => {
    expect(KMS_KEYS.map(kmsKeyLabel)).toEqual(['(default) aws/rds', 'lc-rds-backups']);
    expect(kmsKeyLabel({ ...KMS_KEYS[1]!, aliases: [] })).toBe('key-mine');
  });

  it('should read the progress and the owner', () => {
    expect(formatProgress({ status: 'available', percentProgress: 100 })).toBe('Completed');
    expect(formatProgress({ status: 'creating', percentProgress: 40 })).toBe('40%');
    expect(ownerFromArn('arn:aws:rds:us-east-1:000000000000:snapshot:lc-snap')).toBe(
      '000000000000',
    );
  });
});
