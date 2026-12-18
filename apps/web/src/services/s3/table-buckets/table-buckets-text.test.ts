import { describe, expect, it } from 'vitest';

import { identifierError, tableBucketNameError } from './table-buckets-text';

describe('tableBucketNameError', () => {
  it('should accept a name that follows the rules', () => {
    expect(tableBucketNameError('analytics-2026')).toBeUndefined();
  });

  it('should refuse the prefixes and suffixes S3 Tables reserves', () => {
    expect(tableBucketNameError('aws-data')).toBe('Table bucket name must not start with "aws".');
    expect(tableBucketNameError('awsdata')).toBe('Table bucket name must not start with "aws".');
    expect(tableBucketNameError('xn--data')).toBe('Table bucket name must not start with "xn--".');
    expect(tableBucketNameError('data--table-s3')).toBe(
      'Table bucket name must not end with "--table-s3".',
    );
    expect(tableBucketNameError('data-s3alias')).toBe(
      'Table bucket name must not end with "-s3alias".',
    );
  });
});

describe('identifierError', () => {
  it('should refuse a namespace that starts with aws', () => {
    expect(identifierError('namespace', 'aws_sales')).toBe(
      'Namespace name must not start with "aws".',
    );
  });

  it('should accept a table that starts with aws', () => {
    expect(identifierError('table', 'aws_sales')).toBeUndefined();
  });
});
