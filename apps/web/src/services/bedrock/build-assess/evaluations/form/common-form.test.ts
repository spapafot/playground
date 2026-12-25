import { describe, expect, it } from 'vitest';

import { hasErrors } from '../../../components/form-errors';
import {
  datasetNameOf,
  datasetUriError,
  initialCommonValues,
  sourceNameError,
  toCommonInput,
  validateCommonValues,
} from './common-form';

const NOW = new Date('2026-12-04T09:05:07Z');
const MAX_DESCRIPTION_LENGTH = 200;
const COMPLETE = { ...initialCommonValues('job', NOW), outputS3Uri: 's3://lc-bucket/out/' };
const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/11111111-2222-3333-4444-555555555555';

describe('common evaluation form', () => {
  it('should suggest a job name and a role name with the time', () => {
    // Assert
    expect(COMPLETE.jobName).toBe('job-20261204090507');
    expect(COMPLETE.serviceRole).toEqual({
      mode: 'new',
      roleName: 'Amazon-Bedrock-IAM-Role-20261204T090507',
    });
    expect(hasErrors(validateCommonValues(COMPLETE, MAX_DESCRIPTION_LENGTH))).toBe(false);
  });

  it.each([
    ['jobName', { jobName: 'LC_Eval' }],
    ['jobName', { jobName: 'a'.repeat(51) }],
    ['jobName', { jobName: 'lc-' }],
    ['description', { description: 'a'.repeat(201) }],
    ['outputS3Uri', { outputS3Uri: 'lc-bucket' }],
    ['kmsKeyArn', { usesCustomKey: true, kmsKeyArn: 'alias/lc' }],
  ] as const)('should refuse a wrong %s', (field, change) => {
    // Act
    const errors = validateCommonValues({ ...COMPLETE, ...change }, MAX_DESCRIPTION_LENGTH);

    // Assert
    expect(errors[field]).toBeDefined();
    expect(hasErrors(errors)).toBe(true);
  });

  it.each([
    { key: '', value: 'lc' },
    { key: 'team', value: '<b>lc</b>' },
  ])('should count an error of a tag as an error of the form', (tag) => {
    // Act
    const tags = [tag];
    const errors = validateCommonValues({ ...COMPLETE, tags }, MAX_DESCRIPTION_LENGTH);

    // Assert
    expect(hasErrors(errors)).toBe(true);
  });

  it('should send a key only while the own key is chosen', () => {
    // Act
    const values = { ...COMPLETE, kmsKeyArn: ` ${KEY_ARN} ` };

    // Assert
    expect(toCommonInput({ ...values, usesCustomKey: true }, 'role').kmsKeyArn).toBe(KEY_ARN);
    expect(toCommonInput(values, 'role').kmsKeyArn).toBeUndefined();
  });

  it('should name a dataset after its file and keep equal names apart', () => {
    // Assert
    expect(datasetNameOf('s3://lc-bucket/a/my prompts.jsonl')).toBe('my-prompts');
    expect(datasetNameOf('s3://lc-bucket/b/prompts.jsonl', ['prompts'])).toBe('prompts-2');
  });

  it('should take only .jsonl files as a dataset and no spaces in a source name', () => {
    // Assert
    expect(datasetUriError('s3://lc-bucket/prompts.jsonl')).toBeUndefined();
    expect(datasetUriError('s3://lc-bucket/prompts/')).toBeDefined();
    expect(sourceNameError('my-model.v1')).toBeUndefined();
    expect(sourceNameError('my model')).toBeDefined();
  });
});
