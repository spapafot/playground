import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { LocationProbe, renderSettingsRoute } from '../properties/render-settings-route';
import { s3Paths } from '../s3-paths';
import { bucketRoute, createTestBucket, mockS3Api } from '../s3-test-utils';
import { AnalyticsConfigurationPage } from './AnalyticsConfigurationPage';
import { BucketMetricsTab } from './BucketMetricsTab';
import type { BucketMetrics } from './metrics-api';
import { MetricsFilterPage } from './MetricsFilterPage';

const BUCKET_API = '/api/s3/buckets/demo';
const METRICS_ROUTE = `GET ${BUCKET_API}/metrics`;
const HTTP_NO_CONTENT = 204;
const NO_METRICS: BucketMetrics = {
  metricsFilters: { status: 'ok', value: [] },
  analyticsConfigurations: { status: 'ok', value: [] },
};
const TWO_FILTERS: BucketMetrics = {
  ...NO_METRICS,
  metricsFilters: {
    status: 'ok',
    value: [
      { name: 'EntireBucket', filter: { prefix: '', tags: {} } },
      { name: 'logs', filter: { prefix: 'logs/', tags: {} } },
    ],
  },
};

function renderTab() {
  return renderSettingsRoute(s3Paths.bucketTab('demo', 'metrics'), [
    {
      path: s3Paths.bucketPattern,
      element: <BucketMetricsTab bucket={createTestBucket('demo')} />,
    },
  ]);
}

describe('BucketMetricsTab', () => {
  it('should ask for a filter before there is anything to graph', async () => {
    mockS3Api({ [METRICS_ROUTE]: { body: NO_METRICS } });
    renderTab();

    expect(await screen.findByText(/Create a filter to start publishing/)).toBeInTheDocument();
    expect(screen.getByText('No filters')).toBeInTheDocument();
    expect(screen.getByText('No analytics configurations')).toBeInTheDocument();
  });

  it('should graph the requests of the chosen filter', async () => {
    const user = userEvent.setup();
    const api = mockS3Api({ [METRICS_ROUTE]: { body: TWO_FILTERS } });
    renderTab();
    expect(await screen.findByText('Get requests (Count, sum)')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Filter EntireBucket/ }));
    await user.click(await screen.findByRole('option', { name: /logs/ }));

    const requestedPaths = () => api.requests.map((request) => request.path);
    await expect
      .poll(requestedPaths)
      .toContainEqual(expect.stringContaining('/metrics-filters/logs/request-metrics?startTime='));
  });

  it('should delete a filter after a confirmation', async () => {
    const user = userEvent.setup();
    const route = `DELETE ${BUCKET_API}/metrics-filters/logs`;
    const api = mockS3Api({
      [METRICS_ROUTE]: { body: TWO_FILTERS },
      [route]: { status: HTTP_NO_CONTENT },
    });
    renderTab();

    await user.click(await screen.findByRole('checkbox', { name: 'Select filter logs' }));
    await user.click(screen.getByRole('button', { name: 'Delete filter' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Filter deleted: logs.')).toBeInTheDocument();
    expect(api.requestsTo(route)).toHaveLength(1);
  });
});

describe('metrics configuration pages', () => {
  it('should create a filter for the whole bucket', async () => {
    const user = userEvent.setup();
    const route = `PUT ${BUCKET_API}/metrics-filters`;
    const api = mockS3Api({
      ...bucketRoute('demo'),
      [METRICS_ROUTE]: { body: TWO_FILTERS },
      [route]: { status: HTTP_NO_CONTENT },
    });
    renderSettingsRoute(s3Paths.createConfiguration('demo', 'metrics'), [
      { path: s3Paths.createConfigurationPattern('metrics'), element: <MetricsFilterPage /> },
      { path: s3Paths.bucketPattern, element: <LocationProbe /> },
    ]);
    const nameInput = await screen.findByRole('textbox', { name: 'Filter name' });

    await user.type(nameInput, 'logs');
    await user.click(screen.getByRole('button', { name: 'Create filter' }));
    expect(await screen.findByText(/"logs" already exists/)).toBeInTheDocument();
    await user.type(nameInput, '-all');
    await user.click(screen.getByRole('button', { name: 'Create filter' }));

    expect(await screen.findByText('Successfully created filter "logs-all".')).toBeInTheDocument();
    expect(api.requestsTo(route)[0]?.body).toEqual({
      name: 'logs-all',
      filter: { prefix: '', tags: {} },
    });
  });

  it('should save an analytics configuration with its export', async () => {
    const user = userEvent.setup();
    const route = `PUT ${BUCKET_API}/analytics-configurations`;
    const api = mockS3Api({
      ...bucketRoute('demo'),
      [METRICS_ROUTE]: { body: NO_METRICS },
      [route]: { status: HTTP_NO_CONTENT },
    });
    renderSettingsRoute(s3Paths.createConfiguration('demo', 'analytics'), [
      {
        path: s3Paths.createConfigurationPattern('analytics'),
        element: <AnalyticsConfigurationPage />,
      },
      { path: s3Paths.bucketPattern, element: <LocationProbe /> },
    ]);

    await user.type(await screen.findByRole('textbox', { name: 'Configuration name' }), 'usage');
    await user.click(screen.getByRole('radio', { name: 'Enable' }));
    await user.type(screen.getByRole('textbox', { name: 'Destination' }), 's3://reports/usage');
    await user.click(screen.getByRole('button', { name: 'Create configuration' }));

    expect(await screen.findByTestId('location')).toHaveTextContent('?tab=metrics');
    expect(api.requestsTo(route)[0]?.body).toEqual({
      name: 'usage',
      filter: { prefix: '', tags: {} },
      export: { bucket: 'reports', prefix: 'usage' },
    });
  });
});
