import { describe, expect, it } from 'vitest';

import { type BrowserFormValues, validateBrowserForm } from './browser-form';

const VALUES: BrowserFormValues = {
  name: 'support',
  description: '',
  recordingEnabled: true,
  recordingS3Uri: 's3://lc-recordings/a*/',
  role: { mode: 'new', roleName: 'lc-role' },
};

describe('browser form', () => {
  it('should refuse an S3 location that a new role cannot get permission for', () => {
    expect(validateBrowserForm(VALUES).recordingS3Uri).toMatch(/^A new service role can't get/);
  });

  it('should take the same location with an existing role', () => {
    const role = { mode: 'existing' as const, roleArn: 'arn:aws:iam::000000000000:role/lc-role' };
    expect(validateBrowserForm({ ...VALUES, role })).toEqual({
      name: null,
      description: null,
      recordingS3Uri: null,
      role: null,
    });
  });
});
