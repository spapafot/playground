import { describe, expect, it } from 'vitest';

import {
  EMPTY_TABLE_DASHBOARD_FORM,
  toTableDashboardSettings,
  toTableFormValues,
  validateTableDashboardForm,
} from './table-dashboard-form';
import type { TableDashboardSettings } from './table-dashboards-types';

const SETTINGS: TableDashboardSettings = {
  isEnabled: false,
  scope: { mode: 'exclude', tableBuckets: ['archive'] },
  metricCategories: ['storage', 'maintenance'],
  isCloudWatchPublished: true,
  metricsExport: { format: 'CSV', bucketName: 'reports', prefix: 'lens', encryption: 'SSE-S3' },
  tableExport: null,
};

describe('table dashboard form', () => {
  it('should give back the settings it was opened with', () => {
    // Arrange
    const form = toTableFormValues(SETTINGS);

    // Act
    const settings = toTableDashboardSettings(form);

    // Assert
    expect(settings).toEqual(SETTINGS);
  });

  it('should send the categories in a fixed order and no table buckets for all of them', () => {
    const settings = toTableDashboardSettings({
      ...EMPTY_TABLE_DASHBOARD_FORM,
      scopeBuckets: ['left-over'],
      metricCategories: ['maintenance', 'storage'],
    });

    expect(settings.scope).toEqual({ mode: 'all', tableBuckets: [] });
    expect(settings.metricCategories).toEqual(['storage', 'maintenance']);
  });

  it('should ask for a table bucket, a destination bucket and a key when they are needed', () => {
    const errors = validateTableDashboardForm({
      ...EMPTY_TABLE_DASHBOARD_FORM,
      scopeMode: 'include',
      report: { ...EMPTY_TABLE_DASHBOARD_FORM.report, isEnabled: true, encryption: 'SSE-KMS' },
    });

    expect(errors).toEqual({
      scopeBuckets: 'Choose at least one table bucket.',
      exportBucket: 'Choose a destination bucket.',
      exportKeyArn: 'Choose an AWS KMS key.',
    });
  });

  it('should accept a dashboard with the basic storage metrics only', () => {
    const errors = validateTableDashboardForm(EMPTY_TABLE_DASHBOARD_FORM);

    expect(Object.values(errors).filter(Boolean)).toEqual([]);
  });
});
