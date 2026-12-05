import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { API, createInstance } from './connections-test-data';

// Date.now is fixed so the windows the page requests are known
const NOW = Date.parse('2026-11-21T12:00:00.000Z');
const THREE_HOURS_AGO = '2026-11-21T09:00:00.000Z';
const FIVE_MINUTES_AGO = '2026-11-21T11:55:00.000Z';
const END = '2026-11-21T12:00:00.000Z';
const INSTANCE = createInstance('lc-pg');
const INSIGHTS_API = `/api/rds/insights/${INSTANCE.resourceId ?? ''}`;

function dbLoadPath(start: string, period: number): string {
  return `${INSIGHTS_API}/db-load?startTime=${encodeURIComponent(start)}&endTime=${encodeURIComponent(END)}&periodSeconds=${period}`;
}

function topPath(start: string, group: string): string {
  return `${INSIGHTS_API}/top?startTime=${encodeURIComponent(start)}&endTime=${encodeURIComponent(END)}&group=${group}`;
}

const LOAD = {
  body: {
    series: [
      {
        id: 'db.load.avg',
        label: 'DB load',
        points: [
          { timestamp: '2026-11-21T10:00:00.000Z', value: 0 },
          { timestamp: '2026-11-21T11:00:00.000Z', value: 0.5 },
        ],
      },
    ],
  },
};

describe('CloudWatch Database Insights', () => {
  beforeEach(() => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should show "No instances found" without instances', async () => {
    mockApi({ [API.instances]: { body: { instances: [] } } });

    renderApp('/rds/database-insights');

    expect(await screen.findByRole('heading', { name: 'Database Insights' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText('No instances found')).toHaveLength(2));
    expect(screen.getByText('Database Instance')).toBeInTheDocument();
    for (const range of ['5m', '30m', '3h', '12h', 'Custom']) {
      expect(screen.getAllByText(range).length).toBeGreaterThan(0);
    }
  });

  it('should graph the DB load of the first instance for the last 3 hours', async () => {
    // Arrange
    const fetchMock = mockApi({
      [API.instances]: { body: { instances: [INSTANCE] } },
      [dbLoadPath(THREE_HOURS_AGO, 60)]: LOAD,
      [topPath(THREE_HOURS_AGO, 'db.sql_tokenized')]: { body: { keys: [] } },
    });

    // Act
    renderApp('/rds/database-insights');

    // Assert
    expect(await screen.findByRole('heading', { name: 'DB load' })).toBeInTheDocument();
    expect(
      await screen.findByText('No data was recorded for the selected time range.'),
    ).toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([input]) => String(input))).toContain(
      dbLoadPath(THREE_HOURS_AGO, 60),
    );
    expect(getRequestBodies(fetchMock, 'GET', dbLoadPath(THREE_HOURS_AGO, 60))).toHaveLength(1);
  });

  it('should ask for one-second points for the last 5 minutes and list top waits', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [API.instances]: { body: { instances: [INSTANCE] } },
      [dbLoadPath(THREE_HOURS_AGO, 60)]: LOAD,
      [topPath(THREE_HOURS_AGO, 'db.sql_tokenized')]: { body: { keys: [] } },
      [dbLoadPath(FIVE_MINUTES_AGO, 1)]: LOAD,
      [topPath(FIVE_MINUTES_AGO, 'db.sql_tokenized')]: { body: { keys: [] } },
      [topPath(FIVE_MINUTES_AGO, 'db.wait_event')]: {
        body: { keys: [{ dimensions: { 'db.wait_event.name': 'CPU' }, total: 0.25 }] },
      },
    });
    renderApp('/rds/database-insights');
    await screen.findByRole('heading', { name: 'DB load' });

    await user.click(screen.getByText('5m'));
    await user.click(screen.getByRole('tab', { name: 'Top waits' }));

    const table = await screen.findByRole('table', { name: 'Waits' });
    expect(await within(table).findByText('CPU')).toBeInTheDocument();
    expect(within(table).getByText('0.25')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'GET', dbLoadPath(FIVE_MINUTES_AGO, 1))).toHaveLength(1);
  });
});
