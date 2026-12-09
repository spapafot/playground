import { describe, expect, it } from 'vitest';

import { ApiError } from '../../../api/client';
import {
  formatDateTime,
  formatDuration,
  formatRelativeTime,
  isUnfinishedDeploymentError,
  jobStatusView,
  stepTitle,
} from './deployment-format';
import { hasSource, sourceFromForm, sourceProblem, zipFileProblem } from './deployment-source-form';

const EMPTY_FORM = { method: 'upload' as const, file: null, s3Uri: '', resourceUrl: '' };

describe('deployment-format', () => {
  it('should map the job statuses to the console texts', () => {
    expect(jobStatusView('PENDING')).toEqual({ text: 'Deploying', tone: 'pending' });
    expect(jobStatusView('SUCCEED')).toEqual({ text: 'Deployed', tone: 'success' });
    expect(jobStatusView('FAILED')).toEqual({ text: 'Failed', tone: 'error' });
    expect(jobStatusView('CANCELLING').text).toBe('Cancelled');
  });

  it('should format durations in seconds and minutes', () => {
    expect(formatDuration('2026-12-09T10:00:00Z', '2026-12-09T10:00:01Z')).toBe('1 second');
    expect(formatDuration('2026-12-09T10:00:00Z', '2026-12-09T10:00:02Z')).toBe('2 seconds');
    expect(formatDuration('2026-12-09T10:00:00Z', '2026-12-09T10:01:05Z')).toBe(
      '1 minute 5 seconds',
    );
    expect(formatDuration(null, '2026-12-09T10:00:02Z')).toBe('-');
  });

  it('should count relative time in minutes at the least', () => {
    const now = Date.parse('2026-12-09T10:16:30Z');
    expect(formatRelativeTime('2026-12-09T10:16:00Z', now)).toBe('0 minutes ago');
    expect(formatRelativeTime('2026-12-09T10:00:00Z', now)).toBe('16 minutes ago');
    expect(formatRelativeTime(null, now)).toBe('-');
  });

  it('should format the start time as the console does', () => {
    expect(formatDateTime('2026-12-08T21:21:00')).toBe('12/8/2026, 9:21 PM');
  });

  it('should name steps in sentence case', () => {
    expect(stepTitle('DEPLOY')).toBe('Deploy');
  });

  it('should recognise only the "not finished" conflict', () => {
    expect(
      isUnfinishedDeploymentError(new ApiError(409, 'Conflict', 'The last job 2 was not finished')),
    ).toBe(true);
    expect(isUnfinishedDeploymentError(new ApiError(409, 'Conflict', 'already exists'))).toBe(
      false,
    );
  });
});

describe('deployment-source-form', () => {
  it('should treat an S3 key ending in .zip as ZIP and anything else as a prefix', () => {
    expect(sourceFromForm({ ...EMPTY_FORM, method: 's3', s3Uri: 's3://bucket/site.zip' })).toEqual({
      kind: 'url',
      sourceUrl: 's3://bucket/site.zip',
      sourceUrlType: 'ZIP',
    });
    expect(sourceFromForm({ ...EMPTY_FORM, method: 's3', s3Uri: ' s3://bucket/site ' })).toEqual({
      kind: 'url',
      sourceUrl: 's3://bucket/site',
      sourceUrlType: 'BUCKET_PREFIX',
    });
  });

  it('should refuse a location that is not s3:// and a URL that is not http', () => {
    expect(sourceProblem({ ...EMPTY_FORM, method: 's3', s3Uri: 'bucket/site' })).not.toBeNull();
    expect(
      sourceProblem({ ...EMPTY_FORM, method: 'url', resourceUrl: 'ftp://example.com/a.zip' }),
    ).not.toBeNull();
    expect(sourceFromForm({ ...EMPTY_FORM, method: 'url', resourceUrl: 'nope' })).toBeNull();
  });

  it('should check the zip name and size', () => {
    expect(zipFileProblem(new File(['x'], 'site.zip'))).toBeNull();
    expect(zipFileProblem(new File(['x'], 'site.tar'))).toBe('Choose a .zip file.');
    expect(zipFileProblem(new File([], 'empty.zip'))).toBe('The zip file is empty.');
  });

  it('should need a source for the chosen method only', () => {
    expect(hasSource(EMPTY_FORM)).toBe(false);
    expect(hasSource({ ...EMPTY_FORM, method: 'url', resourceUrl: 'https://a' })).toBe(true);
  });
});
