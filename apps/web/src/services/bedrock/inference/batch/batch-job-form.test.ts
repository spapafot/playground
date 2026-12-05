import { describe, expect, it } from 'vitest';

import { parseTimeout, validateInputUri, validateJobName, validateTimeout } from './batch-job-form';

describe('batch job form', () => {
  it.each([
    ['lc-batch-job', true],
    ['lc.job+1', true],
    ['lc_job', false],
    ['-job', false],
    ['j'.repeat(64), false],
  ])('should check the job name %s', (name, isValid) => {
    expect(validateJobName(name) === null).toBe(isValid);
  });

  it.each([
    ['', true],
    ['24', true],
    ['168', true],
    ['23', false],
    ['169', false],
    ['24.5', false],
  ])('should check the timeout %s', (timeout, isValid) => {
    expect(validateTimeout(timeout) === null).toBe(isValid);
  });

  it('should only accept a .jsonl object as input', () => {
    expect(validateInputUri('s3://lc-bucket/in/records.jsonl')).toBeNull();
    expect(validateInputUri('s3://lc-bucket/in/')).toMatch(/does not read folders/);
    expect(validateInputUri('https://lc-bucket/in.jsonl')).toMatch(/S3 URI/);
  });

  it('should send no timeout when the field is empty', () => {
    expect(parseTimeout(' ')).toBeUndefined();
    expect(parseTimeout('48')).toBe(48);
  });
});
