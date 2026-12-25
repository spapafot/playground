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
  storageLensGroups: { mode: 'exclude', names: ['archive'] },
  isCloudWatchPublished: true,
  metricsExport: {
    format: 'Parquet',
    bucketName: 'reports',
    prefix: 'lens',
    encryption: 'SSE-KMS',
    kmsKeyArn: 'arn:aws:kms:us-east-1:000000000000:key/1',
  },
  tableExport: null,
  expandedPrefixesExport: { bucket: null, table: { encryption: 'SSE-S3' } },
};

describe('toFormValues', () => {
  it('should bring stored settings back unchanged', () => {
    expect(toDashboardSettings(toFormValues(SETTINGS))).toEqual(SETTINGS);
  });

  it('should bring back a table bucket report and every Storage Lens group', () => {
    const settings: DashboardSettings = {
      ...SETTINGS,
      storageLensGroups: { mode: 'all', names: [] },
      metricsExport: null,
      tableExport: { encryption: 'none' },
      expandedPrefixesExport: null,
    };

    expect(toDashboardSettings(toFormValues(settings))).toEqual(settings);
  });

  it('should keep the table bucket export that a report has next to its bucket', () => {
    const report = SETTINGS.metricsExport;
    const settings: DashboardSettings = {
      ...SETTINGS,
      tableExport: { encryption: 'SSE-S3' },
      expandedPrefixesExport: { bucket: report, table: { encryption: 'none' } },
    };
    const form = toFormValues(settings);

    const unchanged = toDashboardSettings(form);
    const movedToTableBucket = toDashboardSettings({
      ...form,
      defaultReport: { ...form.defaultReport, bucketType: 'table', encryption: 'none' },
    });
    const turnedOff = toDashboardSettings({
      ...form,
      defaultReport: { ...form.defaultReport, isEnabled: false },
    });

    expect(unchanged).toEqual(settings);
    expect(movedToTableBucket).toMatchObject({
      metricsExport: null,
      tableExport: { encryption: 'none' },
    });
    expect(turnedOff).toMatchObject({ metricsExport: null, tableExport: null });
  });

  it('should drop the advanced reports and groups of a free dashboard', () => {
    const form = { ...toFormValues(SETTINGS), tier: 'free' as const };

    expect(toDashboardSettings(form)).toMatchObject({
      storageLensGroups: null,
      expandedPrefixesExport: null,
      metricsExport: SETTINGS.metricsExport,
    });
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
      defaultReport: {
        ...EMPTY_DASHBOARD_FORM.defaultReport,
        isEnabled: true,
        encryption: 'SSE-KMS',
      },
    });

    expect(errors).toMatchObject({
      exportBucket: 'Choose a destination bucket.',
      exportKeyArn: 'Choose an AWS KMS key.',
    });
  });

  it('should not want a bucket for a report to a table bucket', () => {
    const errors = validateDashboardForm({
      ...EMPTY_DASHBOARD_FORM,
      defaultReport: {
        ...EMPTY_DASHBOARD_FORM.defaultReport,
        isEnabled: true,
        bucketType: 'table',
      },
    });

    expect(errors.exportBucket).toBeUndefined();
  });

  it('should want valid group names unless every group is included', () => {
    const form = {
      ...EMPTY_DASHBOARD_FORM,
      tier: 'advanced' as const,
      hasGroupAggregation: true,
      groupNames: ['has space'],
    };

    expect(validateDashboardForm(form).groupNames).toBe(
      'Group names have up to 64 letters, digits, hyphens and underscores.',
    );
    expect(validateDashboardForm({ ...form, includesAllGroups: true }).groupNames).toBeUndefined();
  });
});
