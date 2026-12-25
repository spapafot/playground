import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { TableDashboard, TableDashboardSettings } from './table-dashboards-types';

const API = '/api/s3/storage-lens-tables';
const PAGE = '/s3/lens/tables';
const LIST_PAGE = '/s3/lens?tab=table-buckets';
const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/report';
const TABLE_BUCKETS = {
  '/api/s3/table-buckets': {
    body: {
      buckets: [
        {
          name: 'analytics',
          arn: 'arn:aws:s3tables:us-east-1:000000000000:bucket/analytics',
          region: 'us-east-1',
          creationDate: '2026-12-01T10:00:00.000Z',
        },
      ],
    },
  },
};
const BASIC_SETTINGS: TableDashboardSettings = {
  isEnabled: true,
  scope: { mode: 'all', tableBuckets: [] },
  metricCategories: [],
  isCloudWatchPublished: false,
  metricsExport: null,
  tableExport: null,
};
const DASHBOARD: TableDashboard = {
  name: 'tables',
  arn: 'arn:aws:s3tables:us-east-1:000000000000:storage-lens/tables',
  settings: {
    isEnabled: false,
    scope: { mode: 'include', tableBuckets: ['analytics'] },
    metricCategories: ['activity', 'maintenance'],
    isCloudWatchPublished: true,
    metricsExport: null,
    tableExport: { encryption: 'SSE-KMS', kmsKeyArn: KEY_ARN },
  },
  tags: { team: 's3' },
};

describe('S3 Storage Lens for Tables dashboards', () => {
  it('should list the dashboards of table buckets on their own tab and delete one', async () => {
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [API]: () => ({
        body: {
          dashboards: isDeleted
            ? []
            : [{ name: 'tables', arn: DASHBOARD.arn, homeRegion: 'us-east-1', isEnabled: true }],
        },
      }),
      [`DELETE ${API}/tables`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(LIST_PAGE);

    expect(await screen.findByRole('link', { name: 'tables' })).toHaveAttribute(
      'href',
      `${PAGE}/dashboard/tables`,
    );
    expect(screen.getByRole('tab', { name: 'Table buckets' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.click(screen.getByRole('radio', { name: 'Select tables' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Your table buckets and their tables/)).toBeInTheDocument();
    await user.type(within(dialog).getByRole('textbox'), 'tables');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Successfully deleted dashboard "tables"')).toBeInTheDocument();
    expect(
      await screen.findByText("You don't have any S3 Storage Lens for Tables dashboards."),
    ).toBeInTheDocument();
  });

  it('should show the scope, the metrics and the exports of a dashboard', async () => {
    mockApi({ [`${API}/tables`]: { body: { dashboard: DASHBOARD } } });
    renderApp(`${PAGE}/dashboard/tables`);

    expect(await screen.findByRole('link', { name: 'analytics' })).toHaveAttribute(
      'href',
      '/s3/table-buckets/analytics',
    );
    expect(screen.getByText('Include specific table buckets')).toBeInTheDocument();
    expect(screen.getByText('Activity metrics, Maintenance metrics')).toBeInTheDocument();
    expect(screen.getByText('Table bucket')).toBeInTheDocument();
    expect(screen.getByText('AWS Key Management Service keys (SSE-KMS)')).toBeInTheDocument();
    expect(screen.getByText(/records no storage metrics/)).toBeInTheDocument();
    expect(screen.getByText('team')).toBeInTheDocument();
  });
});

describe('Create S3 Storage Lens for Tables dashboard', () => {
  it('should ask for a table bucket and a name, then send the dashboard', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...TABLE_BUCKETS,
      [`POST ${API}`]: { status: 201, body: { dashboard: { name: 'tables' } } },
      [`${API}/tables`]: { body: { dashboard: DASHBOARD } },
    });
    renderApp(`${PAGE}/create`);

    await user.click(await screen.findByRole('radio', { name: 'Include specific table buckets' }));
    await user.click(screen.getByRole('button', { name: 'Create dashboard' }));

    expect(await screen.findByText('Choose at least one table bucket.')).toBeInTheDocument();
    expect(screen.getByText(/^Enter up to 64 letters/)).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: 'Dashboard name' }), 'tables');
    await user.click(screen.getByRole('button', { name: /Table buckets to include/ }));
    await user.click(await screen.findByRole('option', { name: 'analytics' }));
    await user.click(screen.getByRole('checkbox', { name: /^Maintenance metrics/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Activity metrics/ }));
    await user.click(screen.getByRole('checkbox', { name: /^CloudWatch publishing/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Metrics export/ }));
    await user.click(screen.getByRole('radio', { name: 'Table bucket' }));
    await user.click(screen.getByRole('button', { name: 'Create dashboard' }));

    expect(await screen.findByText('Successfully created dashboard "tables"')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API)).toEqual([
      {
        name: 'tables',
        settings: {
          isEnabled: true,
          scope: { mode: 'include', tableBuckets: ['analytics'] },
          metricCategories: ['activity', 'maintenance'],
          isCloudWatchPublished: true,
          metricsExport: null,
          tableExport: { encryption: 'none' },
        },
      },
    ]);
  });

  it('should send a metrics export to a general purpose bucket', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      '/api/s3/buckets': {
        body: {
          buckets: [
            {
              name: 'reports',
              arn: 'arn:aws:s3:::reports',
              region: 'us-east-1',
              creationDate: '2026-12-01T10:00:00.000Z',
            },
          ],
        },
      },
      [`POST ${API}`]: { status: 201, body: { dashboard: { name: 'basic' } } },
      [`${API}/basic`]: { body: { dashboard: { ...DASHBOARD, name: 'basic' } } },
    });
    renderApp(`${PAGE}/create`);

    await user.type(await screen.findByRole('textbox', { name: 'Dashboard name' }), 'basic');
    await user.click(screen.getByRole('checkbox', { name: /^Metrics export/ }));
    await user.click(screen.getByRole('button', { name: 'Create dashboard' }));
    expect(await screen.findByText('Choose a destination bucket.')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Apache Parquet' }));
    await user.click(screen.getByRole('button', { name: /Destination bucket/ }));
    await user.click(await screen.findByRole('option', { name: 'reports' }));
    await user.click(screen.getByRole('button', { name: 'Create dashboard' }));

    expect(await screen.findByText('Successfully created dashboard "basic"')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API)).toEqual([
      {
        name: 'basic',
        settings: {
          ...BASIC_SETTINGS,
          metricsExport: { format: 'Parquet', bucketName: 'reports', encryption: 'none' },
        },
      },
    ]);
  });
});

describe('Edit S3 Storage Lens for Tables dashboard', () => {
  it('should save the changed settings and keep the others', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...TABLE_BUCKETS,
      [`${API}/tables`]: { body: { dashboard: DASHBOARD } },
      [`PUT ${API}/tables`]: { status: 204 },
    });
    renderApp(`${PAGE}/dashboard/tables/edit`);

    await user.click(await screen.findByRole('radio', { name: 'Enabled' }));
    await user.click(screen.getByRole('checkbox', { name: /^Activity metrics/ }));
    await user.click(screen.getByRole('checkbox', { name: /^CloudWatch publishing/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Successfully edited dashboard "tables"')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${API}/tables`)).toEqual([
      {
        settings: {
          ...DASHBOARD.settings,
          isEnabled: true,
          metricCategories: ['maintenance'],
          isCloudWatchPublished: false,
        },
        loaded: DASHBOARD.settings,
      },
    ]);
  });
});
