import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { createLogGroupSummary, LAMBDA_GROUP_NAME, logsApiUrls } from '../logs-test-data';
import type { QueryResult } from './insights-types';

const PAGE_PATH = '/cloudwatch/logs-insights';
const QUERIES_URL = '/api/cloudwatch/logs/queries';
const QUERY_ID = '00000000-0000-4000-8000-000000000007';
const ESSENTIALS_GROUP_NAME = '/lc-logs/archive';

const statsResult: QueryResult = {
  id: QUERY_ID,
  status: 'Complete',
  fields: ['bin(5m)', 'count(*)'],
  records: [
    { 'bin(5m)': '2026-12-18 10:00:00.000', 'count(*)': '3' },
    { 'bin(5m)': '2026-12-18 10:05:00.000', 'count(*)': '5' },
  ],
  statistics: { recordsMatched: 8, recordsScanned: 8, bytesScanned: 400 },
};

function pageRoutes(result: QueryResult = statsResult) {
  return {
    [logsApiUrls.logGroups]: {
      body: {
        logGroups: [
          createLogGroupSummary(LAMBDA_GROUP_NAME),
          createLogGroupSummary(ESSENTIALS_GROUP_NAME, { logGroupClass: 'INFREQUENT_ACCESS' }),
        ],
      },
    },
    [`POST ${QUERIES_URL}`]: { status: 201, body: { queryId: QUERY_ID } },
    [`${QUERIES_URL}/${QUERY_ID}`]: { body: { query: result } },
  };
}

async function waitForPage(): Promise<void> {
  await screen.findByRole('button', { name: 'Run' });
  await screen.findByText(/Welcome to Log Analytics/);
}

function sentQueries(fetchMock: ReturnType<typeof mockApi>) {
  return getRequestBodies(fetchMock, 'POST', QUERIES_URL) as Array<{
    queryString: string;
    logGroupNames: string[];
    startTime: number;
    endTime: number;
  }>;
}

describe('Log Analytics tools', () => {
  it('should add stats before sort and limit and open the results on a chart', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(pageRoutes());
    renderApp(PAGE_PATH);
    await waitForPage();

    // Act
    await user.click(screen.getByRole('button', { name: 'Add stats to visualize' }));

    // Assert
    expect(await screen.findByRole('tab', { name: 'Visualization' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getAllByText('count(*)').length).toBeGreaterThan(0);
    expect(sentQueries(fetchMock)[0]?.queryString).toBe(
      'fields @timestamp, @message\n| stats count(*) by bin(5m)',
    );
    expect(screen.getByLabelText('Query')).toHaveValue(
      'fields @timestamp, @message\n| stats count(*) by bin(5m)',
    );
  });

  it('should run the query with the pattern command from "Analyze patterns"', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      pageRoutes({
        ...statsResult,
        fields: ['@pattern', '@sampleCount', '@ratio'],
        records: [{ '@pattern': 'GET <*> 200', '@sampleCount': '6', '@ratio': '1' }],
      }),
    );
    renderApp(PAGE_PATH);
    await waitForPage();

    // Act
    await user.click(screen.getByRole('button', { name: 'Analyze patterns' }));

    // Assert
    expect(await screen.findByText('GET <*> 200')).toBeInTheDocument();
    expect(sentQueries(fetchMock)[0]?.queryString).toMatch(/\| pattern @message$/);
    expect(screen.getByRole('tab', { name: 'Logs' })).toHaveAttribute('aria-selected', 'true');
  });

  it('should query only the log groups of the chosen log class', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(pageRoutes());
    renderApp(PAGE_PATH);
    await waitForPage();

    // Act
    await user.click(screen.getByRole('button', { name: /Log class/ }));
    await user.click(await screen.findByRole('option', { name: 'Essentials' }));
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    await screen.findByRole('tab', { name: 'Visualization' });
    expect(sentQueries(fetchMock)[0]?.logGroupNames).toEqual([ESSENTIALS_GROUP_NAME]);
  });

  it('should query only the log groups whose names start with a prefix filter', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(pageRoutes());
    renderApp(PAGE_PATH);
    await waitForPage();
    await user.click(screen.getByRole('button', { name: /Log class/ }));
    await user.click(await screen.findByRole('option', { name: 'Essentials' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Add filter' }));
    await user.click(await screen.findByRole('menuitem', { name: /Log group name prefix/ }));
    const prefix = screen.getByRole('textbox', { name: /Log group name prefix/ });
    await user.type(prefix, '/lc-logs/a, /bad prefix');
    expect(
      screen.getByText('Log group names use letters, numbers and the characters . - _ / #.'),
    ).toBeVisible();
    await user.clear(prefix);
    await user.type(prefix, '/lc-logs/ar');
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    await screen.findByRole('tab', { name: 'Visualization' });
    expect(sentQueries(fetchMock)[0]?.logGroupNames).toEqual([ESSENTIALS_GROUP_NAME]);
    await user.click(
      screen.getByRole('button', { name: 'Remove the log group name prefix filter' }),
    );
    expect(screen.queryByRole('textbox', { name: /Log group name prefix/ })).toBeNull();
  });

  it('should not run when no log group starts with the prefix', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(pageRoutes());
    renderApp(PAGE_PATH);
    await waitForPage();

    // Act
    await user.click(screen.getByRole('button', { name: 'Add filter' }));
    await user.click(await screen.findByRole('menuitem', { name: /Log group name prefix/ }));
    await user.type(screen.getByRole('textbox', { name: /Log group name prefix/ }), '/nothing');
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    expect(
      await screen.findByText('No log group of this log class starts with these prefixes.'),
    ).toBeVisible();
    expect(sentQueries(fetchMock)).toHaveLength(0);
  });

  it('should link "Live tail" to live tail with the chosen log groups', async () => {
    // Arrange
    mockApi(pageRoutes());

    // Act
    renderApp(`${PAGE_PATH}?logGroup=${encodeURIComponent(LAMBDA_GROUP_NAME)}`);

    // Assert
    await waitForPage();
    expect(screen.getByRole('link', { name: 'Live tail' })).toHaveAttribute(
      'href',
      `/cloudwatch/logs-insights/live-tail?logGroup=${encodeURIComponent(LAMBDA_GROUP_NAME)}`,
    );
  });

  it('should run over a custom range picked in UTC', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(pageRoutes());
    renderApp(PAGE_PATH);
    await waitForPage();

    // Act
    await user.click(screen.getByRole('button', { name: /^Custom time range/ }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByLabelText('Start date'), '2026/12/18');
    await user.type(dialog.getByLabelText('Start time'), '10:00:00');
    await user.type(dialog.getByLabelText('End date'), '2026/12/18');
    await user.type(dialog.getByLabelText('End time'), '11:30:00');
    await user.click(dialog.getByRole('button', { name: 'Apply' }));
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    await screen.findByRole('tab', { name: 'Visualization' });
    expect(sentQueries(fetchMock)[0]).toMatchObject({
      startTime: Date.parse('2026-12-18T10:00:00Z'),
      endTime: Date.parse('2026-12-18T11:30:00Z'),
    });
  });
});
