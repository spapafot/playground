import { describe, expect, it } from 'vitest';

import {
  buildObjectArn,
  buildObjectUrl,
  buildS3Uri,
  compareObjectNames,
  formatBytes,
  formatObjectType,
  formatPercentage,
  formatStorageClass,
  getObjectName,
  getParentPrefix,
  splitPrefixIntoFolders,
  toObjectRows,
} from './s3-format';

describe('formatBytes', () => {
  it('should print zero bytes without a decimal', () => {
    expect(formatBytes(0)).toBe('0 B');
  });

  it('should print one decimal for every non-zero size', () => {
    expect(formatBytes(17)).toBe('17.0 B');
    expect(formatBytes(2253)).toBe('2.2 KB');
    expect(formatBytes(79872)).toBe('78.0 KB');
    expect(formatBytes(374477)).toBe('365.7 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(formatBytes(3 * 1024 ** 3)).toBe('3.0 GB');
  });

  it('should stay in the largest unit for sizes beyond it', () => {
    expect(formatBytes(2048 * 1024 ** 4)).toBe('2048.0 TB');
  });
});

describe('formatObjectType', () => {
  it('should return the extension of the file name', () => {
    expect(formatObjectType('site/index.html')).toBe('html');
    expect(formatObjectType('archive.tar.gz')).toBe('gz');
  });

  it('should return a dash when the name has no extension', () => {
    expect(formatObjectType('docs/README')).toBe('-');
    expect(formatObjectType('.gitignore')).toBe('-');
    expect(formatObjectType('v1.2/notes')).toBe('-');
  });
});

describe('formatStorageClass', () => {
  it('should show Standard when the emulator reports no storage class', () => {
    expect(formatStorageClass(null)).toBe('Standard');
    expect(formatStorageClass('STANDARD')).toBe('Standard');
  });

  it('should name the storage class of directory buckets', () => {
    expect(formatStorageClass('EXPRESS_ONEZONE')).toBe('Express One Zone');
  });

  it('should keep an unknown storage class as is', () => {
    expect(formatStorageClass('FSX_OPENZFS')).toBe('FSX_OPENZFS');
  });
});

describe('key helpers', () => {
  it('should split a key into its name and parent folder', () => {
    expect(getObjectName('docs/img/logo.png')).toBe('logo.png');
    expect(getParentPrefix('docs/img/logo.png')).toBe('docs/img/');
    expect(getObjectName('docs/img/')).toBe('img/');
    expect(getParentPrefix('docs/img/')).toBe('docs/');
    expect(getParentPrefix('logo.png')).toBe('');
  });

  it('should list one folder per prefix segment', () => {
    expect(splitPrefixIntoFolders('a/b/')).toEqual([
      { name: 'a/', prefix: 'a/' },
      { name: 'b/', prefix: 'a/b/' },
    ]);
    expect(splitPrefixIntoFolders('')).toEqual([]);
  });

  it('should build the S3 URI and the encoded object URL', () => {
    expect(buildS3Uri('demo', 'docs/a b.txt')).toBe('s3://demo/docs/a b.txt');
    expect(buildObjectUrl('demo', 'docs/a b.txt')).toBe(
      'https://demo.s3.us-east-1.amazonaws.com/docs/a%20b.txt',
    );
  });

  it('should build the zonal object URL and the s3express ARN of a directory bucket', () => {
    const bucket = {
      name: 'logs--use1-az4--x-s3',
      arn: 'arn:aws:s3express:us-east-1:000000000000:bucket/logs--use1-az4--x-s3',
    };

    expect(buildObjectUrl(bucket.name, 'docs/a b.txt')).toBe(
      'https://logs--use1-az4--x-s3.s3express-use1-az4.us-east-1.amazonaws.com/docs/a%20b.txt',
    );
    expect(buildObjectArn(bucket, 'docs/a b.txt')).toBe(`${bucket.arn}/docs/a b.txt`);
    expect(buildObjectArn({ name: 'demo', arn: '' }, 'a.txt')).toBe('arn:aws:s3:::demo/a.txt');
  });

  it('should give no URL or ARN rather than a wrong one for a directory bucket', () => {
    expect(buildObjectUrl('broken--x-s3', 'a.txt')).toBeUndefined();
    expect(buildObjectArn({ name: 'logs--use1-az4--x-s3', arn: '' }, 'a.txt')).toBeUndefined();
  });
});

describe('formatPercentage', () => {
  it('should print two decimals, or a bare zero for nothing', () => {
    expect(formatPercentage(1, 1)).toBe('100.00%');
    expect(formatPercentage(1, 3)).toBe('33.33%');
    expect(formatPercentage(0, 3)).toBe('0%');
  });
});

describe('toObjectRows', () => {
  it('should name rows relative to the folder and drop the folder marker object', () => {
    // Arrange
    const listing = {
      folders: [{ prefix: 'docs/img/' }],
      objects: [
        { key: 'docs/', size: 0, lastModified: null, etag: '', storageClass: null, restore: null },
        {
          key: 'docs/hello.txt',
          size: 17,
          lastModified: null,
          etag: '',
          storageClass: null,
          restore: null,
        },
      ],
      isTruncated: false,
    };

    // Act
    const rows = toObjectRows(listing, 'docs/');

    // Assert
    expect(rows.map((row) => `${row.kind}:${row.name}`)).toEqual(['folder:img/', 'file:hello.txt']);
  });

  it('should sort names the way the console does', () => {
    // Arrange
    const names = ['index.html', 'chat/', '404/', '_next/', '404.html'];

    // Act
    const sortedNames = names
      .map((name) => ({ name }))
      .sort(compareObjectNames)
      .map((row) => row.name);

    // Assert
    expect(sortedNames).toEqual(['_next/', '404.html', '404/', 'chat/', 'index.html']);
  });
});
