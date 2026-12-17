import { describe, expect, it } from 'vitest';

import {
  EMPTY_DASHBOARD_FORM,
  toDashboardSettings,
  toFormValues,
  validateDashboardForm,
} from './storage-lens-form';
import type { DashboardSettings } from './storage-lens-types';

const SETTINGS: DashboardSettings = {
  isEnabled: true,
  scope: { mode: 'exclude', buckets: ['a-bucket'] },
  metricCategories: ['activity', 'performance'],
  prefixAggregation: { delimiter: '-', maxDepth: 3, minStoragePercentage: 7 },
  isCloudWatchPublished: true,
  metricsExport: {
    format: 'Parquet',
    bucketName: 'reports',
    prefix: 'lens',
    encryption: 'SSE-KMS',
    kmsKeyArn: 'arn:aws:kms:us-east-1:000000000000:key/1',
  },
};

describe('toFormValues', () => {
  it('should bring stored settings back unchanged', () => {
    expect(toDashboardSettings(toFormValues(SETTINGS))).toEqual(SETTINGS);
  });

  it('should keep an advanced dashboard without metric categories', () => {
    const settings = { ...SETTINGS, metricCategories: [] };

    expect(toDashboardSettings(toFormValues(settings))).toEqual(settings);
  });
});

describe('validateDashboardForm', () => {
  it('should accept the default form', () => {
    expect(Object.values(validateDashboardForm(EMPTY_DASHBOARD_FORM)).some(Boolean)).toBe(false);
  });

  it('should want a feature in the advanced tier', () => {
    const form = { ...EMPTY_DASHBOARD_FORM, tier: 'advanced' as const, metricCategories: [] };

    expect(validateDashboardForm(form).metricCategories).toBe(
      'Choose at least one category of metrics.',
    );
  });

  it('should want a bucket and a key for an encrypted export', () => {
    const errors = validateDashboardForm({
      ...EMPTY_DASHBOARD_FORM,
      hasExport: true,
      exportEncryption: 'SSE-KMS',
    });

    expect(errors).toMatchObject({
      exportBucket: 'Choose a destination bucket.',
      exportKeyArn: 'Choose an AWS KMS key.',
    });
  });
});
