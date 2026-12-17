import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { Dashboard, DashboardSettings } from './storage-lens-types';

const API = '/api/s3/storage-lens';
const PAGE = '/s3/lens';
const BUCKETS = {
  '/api/s3/buckets': {
    body: {
      buckets: [
        {
          name: 'demo-bucket',
          arn: 'arn:aws:s3:::demo-bucket',
          region: 'us-east-1',
          creationDate: '2026-12-01T10:00:00.000Z',
        },
      ],
    },
  },
};
const FREE_SETTINGS: DashboardSettings = {
  isEnabled: true,
  scope: { mode: 'all', buckets: [] },
  metricCategories: [],
  prefixAggregation: null,
  isCloudWatchPublished: false,
  metricsExport: null,
};
const DASHBOARD: Dashboard = {
  name: 'costs',
  arn: 'arn:aws:s3:us-east-1:000000000000:storage-lens/costs',
  settings: {
    ...FREE_SETTINGS,
    scope: { mode: 'exclude', buckets: ['demo-bucket'] },
    metricCategories: ['activity'],
    prefixAggregation: { delimiter: '/', maxDepth: 3, minStoragePercentage: 5 },
  },
  tags: { team: 's3' },
};

describe('Storage Lens dashboards', () => {
  it('should say that there are no metrics and delete a dashboard', async () => {
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [API]: () => ({
        body: {
          dashboards: isDeleted
            ? []
            : [{ name: 'costs', arn: DASHBOARD.arn, homeRegion: 'us-east-1', isEnabled: false }],
        },
      }),
      [`DELETE ${API}/costs`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(PAGE);

    expect(await screen.findByText('Disabled')).toBeInTheDocument();
    expect(screen.getByText(/records no storage metrics/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Select costs' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'costs');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Successfully deleted dashboard "costs"')).toBeInTheDocument();
  });

  it('should show the configuration of a dashboard', async () => {
    mockApi({ [`${API}/costs`]: { body: { dashboard: DASHBOARD } } });
    renderApp(`${PAGE}/dashboard/costs`);

    expect(await screen.findByText('Advanced tier')).toBeInTheDocument();
    expect(screen.getByText('Activity metrics')).toBeInTheDocument();
    expect(screen.getByText('5%')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'demo-bucket' })).toBeInTheDocument();
    expect(screen.getByText('team')).toBeInTheDocument();
  });
});

describe('Create dashboard', () => {
  it('should ask for the missing choices before it creates an advanced dashboard', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...BUCKETS,
      [`POST ${API}`]: { status: 201, body: { dashboard: { name: 'costs' } } },
      [`${API}/costs`]: { body: { dashboard: DASHBOARD } },
    });
    renderApp(`${PAGE}/create`);

    await user.click(await screen.findByRole('radio', { name: 'Include specific buckets' }));
    await user.click(screen.getByRole('radio', { name: /^Advanced tier/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Performance metrics/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Prefix aggregation/ }));
    const depth = screen.getByRole('spinbutton', { name: 'Prefix depth' });
    await user.clear(depth);
    await user.type(depth, '11');
    await user.click(screen.getByRole('button', { name: 'Create dashboard' }));

    expect(await screen.findByText('Choose at least one bucket.')).toBeInTheDocument();
    expect(screen.getByText('Enter a whole number from 1 to 10.')).toBeInTheDocument();
    expect(screen.getByText(/^Enter up to 64 letters/)).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: 'Dashboard name' }), 'costs');
    await user.click(screen.getByRole('button', { name: /Buckets to include/ }));
    await user.click(await screen.findByRole('option', { name: 'demo-bucket' }));
    await user.clear(depth);
    await user.type(depth, '4');
    await user.click(screen.getByRole('button', { name: 'Create dashboard' }));

    expect(await screen.findByText('Successfully created dashboard "costs"')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API)).toEqual([
      {
        name: 'costs',
        settings: {
          ...FREE_SETTINGS,
          scope: { mode: 'include', buckets: ['demo-bucket'] },
          metricCategories: [
            'activity',
            'detailedStatusCodes',
            'costOptimization',
            'dataProtection',
          ],
          prefixAggregation: { delimiter: '/', maxDepth: 4, minStoragePercentage: 1 },
        },
      },
    ]);
  });

  it('should show why the name was refused', async () => {
    const user = userEvent.setup();
    mockApi({
      ...BUCKETS,
      [`POST ${API}`]: {
        status: 409,
        body: errorBody('ConfigurationAlreadyExists', 'The name is taken'),
      },
    });
    renderApp(`${PAGE}/create`);

    await user.type(await screen.findByRole('textbox', { name: 'Dashboard name' }), 'costs');
    await user.click(screen.getByRole('button', { name: 'Create dashboard' }));

    expect(await screen.findByText('The name is taken')).toBeInTheDocument();
  });
});

describe('Edit dashboard', () => {
  it('should drop the advanced settings in the free tier', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...BUCKETS,
      [`${API}/costs`]: { body: { dashboard: DASHBOARD } },
      [`PUT ${API}/costs`]: { status: 204 },
    });
    renderApp(`${PAGE}/dashboard/costs/edit`);

    await user.click(await screen.findByRole('radio', { name: /^Free tier/ }));
    await user.click(screen.getByRole('radio', { name: 'Disabled' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Successfully edited dashboard "costs"')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${API}/costs`)).toEqual([
      { settings: { ...FREE_SETTINGS, isEnabled: false, scope: DASHBOARD.settings.scope } },
    ]);
  });
});
