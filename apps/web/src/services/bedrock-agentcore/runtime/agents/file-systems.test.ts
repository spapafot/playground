import { describe, expect, it } from 'vitest';

import type { FileSystem } from '../runtime-types';
import { formatFileSystemSource, validateFileSystem } from './file-systems';

const SESSION: FileSystem = {
  type: 'SESSION_STORAGE',
  mountPath: '/mnt/session',
  source: null,
  prefix: null,
};
const BUCKET: FileSystem = {
  type: 'S3_BUCKET',
  mountPath: '/mnt/data',
  source: 'lc-data',
  prefix: 'in/{runtimeSessionId}/',
};

describe('file-systems', () => {
  it('should accept a bucket with a prefix for each session', () => {
    expect(validateFileSystem(BUCKET, [SESSION])).toEqual({
      type: null,
      mountPath: null,
      source: null,
      prefix: null,
    });
    expect(formatFileSystemSource(BUCKET)).toBe('s3://lc-data/in/{runtimeSessionId}/');
    expect(formatFileSystemSource(SESSION)).toBe('');
  });

  it('should refuse a second session storage and a mount path that is taken', () => {
    const errors = validateFileSystem({ ...SESSION, mountPath: '/mnt/session/' }, [SESSION]);
    expect(errors.type).toBe('An agent can have 1 of this type: Managed session storage.');
    expect(errors.mountPath).toBe('Another file system has this mount path.');
  });

  it.each(['', '/mnt/', '/data', '/mnt/a/b'])('should refuse "%s" as a mount path', (mountPath) => {
    expect(validateFileSystem({ ...SESSION, mountPath }, []).mountPath).toBe(
      'Enter the name of one folder, such as data.',
    );
  });

  it('should refuse a mount path with more than 195 characters after /mnt/', () => {
    const errorOf = (length: number) =>
      validateFileSystem({ ...SESSION, mountPath: `/mnt/${'a'.repeat(length)}` }, []).mountPath;
    expect(errorOf(195)).toBeNull();
    expect(errorOf(196)).toBe('Use up to 195 characters.');
  });

  it('should ask for the bucket and for the ARN of an access point', () => {
    expect(validateFileSystem({ ...BUCKET, source: '' }, []).source).toBe('Choose a bucket.');
    const efs: FileSystem = { ...SESSION, type: 'EFS', source: 'fsap-1' };
    expect(validateFileSystem(efs, []).source).toBe('Enter the ARN of an access point.');
  });
});
