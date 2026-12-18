import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { createFunctionDetail, functionApiUrl, functionPageRoutes } from '../lambda-test-data';

const FUNCTION_NAME = 'orders-api';
const MONITOR_PATH = `/lambda/functions/${FUNCTION_NAME}?tab=monitoring`;
const NOW = new Date('2026-11-15T09:00:00.000Z');
const HOUR_MS = 3_600_000;
const detail = createFunctionDetail(FUNCTION_NAME);

function metricsUrl(hours: number, period: number, resource = ''): string {
  const startTime = NOW.getTime() - hours * HOUR_MS;
  const resourceQuery = resource ? `&resource=${resource}` : '';
  return functionApiUrl(
    FUNCTION_NAME,
    `/metrics?startTime=${startTime}&endTime=${NOW.getTime()}&period=${period}${resourceQuery}`,
  );
}

function logTableUrl(table: 'expensive' | 'failed', hours = 3): string {
  const startTime = NOW.getTime() - hours * HOUR_MS;
  return functionApiUrl(
    FUNCTION_NAME,
    `/${table}-invocations?startTime=${startTime}&endTime=${NOW.getTime()}`,
  );
}

const METRICS = [
  {
    id: 'invocations',
    label: 'Invocations',
    points: [{ timestamp: '2026-11-15T08:29:00.000Z', value: 2 }],
  },
  {
    id: 'durationMinimum',
    label: 'Minimum',
    points: [{ timestamp: '2026-11-15T08:29:00.000Z', value: 3.09 }],
  },
  {
    id: 'durationAverage',
    label: 'Average',
    points: [{ timestamp: '2026-11-15T08:29:00.000Z', value: 3.5 }],
  },
  {
    id: 'durationMaximum',
    label: 'Maximum',
    points: [{ timestamp: '2026-11-15T08:29:00.000Z', value: 4 }],
  },
  { id: 'errors', label: 'Errors', points: [{ timestamp: '2026-11-15T08:29:00.000Z', value: 1 }] },
  { id: 'throttles', label: 'Throttles', points: [] },
  { id: 'concurrentExecutions', label: 'Concurrent executions', points: [] },
];

function monitorRoutes(metricsRoutes: Record<string, { body: unknown }>) {
  return {
    ...functionPageRoutes(detail),
    [functionApiUrl(FUNCTION_NAME, '/invocations')]: { body: { invocations: [] } },
    [logTableUrl('expensive')]: { body: { invocations: [] } },
    [logTableUrl('failed')]: { body: { invocations: [] } },
    ...metricsRoutes,
  };
}

describe('MonitorTab', () => {
  beforeEach(() => {
    // Only Date is faked: the graphs ask for a window that ends now, and timers must keep running
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should graph the last 3 hours of CloudWatch metrics with the console legends', async () => {
    // Arrange
    mockApi(monitorRoutes({ [metricsUrl(3, 60)]: { body: { metrics: METRICS } } }));

    // Act
    renderApp(MONITOR_PATH);

    // Assert
    expect(await screen.findAllByText('Invocations [sum: 2]')).not.toHaveLength(0);
    expect(screen.getAllByText('Minimum [3.09]')).not.toHaveLength(0);
    expect(screen.getAllByText('Errors [max: 1]')).not.toHaveLength(0);
    expect(screen.getAllByText('Success rate [min: 50%]')).not.toHaveLength(0);
    expect(screen.getAllByText('Throttles [max: 0]')).not.toHaveLength(0);
    expect(screen.getByRole('button', { name: '3h', pressed: true })).toBeInTheDocument();
    const concurrency = screen.getByRole('region', { name: 'Total concurrent executions' });
    expect(within(concurrency).getByText('No data available.')).toBeInTheDocument();
  });

  it('should read the metrics again for the time range the user picks', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      monitorRoutes({
        [metricsUrl(3, 60)]: { body: { metrics: [] } },
        [metricsUrl(24 * 7, 3600)]: { body: { metrics: METRICS } },
      }),
    );
    renderApp(MONITOR_PATH);
    const invocations = await screen.findByRole('region', { name: 'Invocations' });
    expect(await within(invocations).findByText('No data available.')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: '1w' }));

    // Assert
    expect(await screen.findAllByText('Invocations [sum: 2]')).not.toHaveLength(0);
  });

  it('should narrow the graphs to unqualified invocations', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      monitorRoutes({
        [metricsUrl(3, 60)]: { body: { metrics: [] } },
        [metricsUrl(3, 60, FUNCTION_NAME)]: { body: { metrics: METRICS } },
      }),
    );
    renderApp(MONITOR_PATH);
    const invocations = await screen.findByRole('region', { name: 'Invocations' });
    expect(await within(invocations).findByText('No data available.')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: /Filter metrics by/ }));
    await user.click(await screen.findByRole('option', { name: /Unqualified/ }));

    // Assert
    expect(await screen.findAllByText('Invocations [sum: 2]')).not.toHaveLength(0);
  });

  it('should graph the asynchronous event and stream widgets', async () => {
    // Arrange
    const asyncMetrics = [
      {
        id: 'asyncEventsReceived',
        label: 'Received',
        points: [{ timestamp: '2026-11-15T08:29:00.000Z', value: 4 }],
      },
    ];
    mockApi(monitorRoutes({ [metricsUrl(3, 60)]: { body: { metrics: asyncMetrics } } }));

    // Act
    renderApp(MONITOR_PATH);

    // Assert
    const asyncEvents = await screen.findByRole('region', { name: 'Async events' });
    expect(await within(asyncEvents).findAllByText('Received [sum: 4]')).not.toHaveLength(0);
    expect(screen.getByRole('region', { name: 'Async event age' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Async delivery failures' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Iterator age' })).toBeInTheDocument();
  });

  it('should list the most expensive and the failed invocations from the logs', async () => {
    // Arrange
    mockApi(
      monitorRoutes({
        [metricsUrl(3, 60)]: { body: { metrics: [] } },
        [logTableUrl('expensive')]: {
          body: {
            invocations: [
              {
                timestamp: '2026-11-15T08:29:00.000Z',
                requestId: 'costly-request',
                logStreamName: 'stream-a',
                billedDurationMs: 1509,
                memorySizeMb: 1024,
                billedGbSeconds: 1.509,
              },
            ],
          },
        },
        [logTableUrl('failed')]: {
          body: {
            invocations: [
              {
                timestamp: '2026-11-15T08:30:00.000Z',
                requestId: 'failed-request',
                logStreamName: 'stream-b',
                message: 'Invoke Error {"errorType":"TypeError"}',
              },
            ],
          },
        },
      }),
    );

    // Act
    renderApp(MONITOR_PATH);

    // Assert
    const expensive = await screen.findByRole('table', {
      name: 'Most expensive invocations in GB-seconds (memory assigned * billed duration)',
    });
    expect(await within(expensive).findByText('costly-request')).toBeInTheDocument();
    expect(within(expensive).getByText('1.509')).toBeInTheDocument();
    expect(within(expensive).getByRole('link', { name: 'stream-a' })).toHaveAttribute(
      'href',
      `/cloudwatch/log-groups/${encodeURIComponent(detail.logGroup)}/streams/stream-a`,
    );
    const failed = screen.getByRole('table', {
      name: 'Failed invocations (execution errors, runtime exceptions, timeouts)',
    });
    expect(await within(failed).findByText('failed-request')).toBeInTheDocument();
    expect(within(failed).getByText(/TypeError/)).toBeInTheDocument();
    expect(within(failed).getByRole('link', { name: 'stream-b' })).toBeInTheDocument();
  });

  it('should show an error with a retry when the metrics cannot be read', async () => {
    // Arrange
    mockApi(monitorRoutes({}));

    // Act
    renderApp(MONITOR_PATH);

    // Assert
    expect(await screen.findByText('Failed to load metrics')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Recent invocations' })).toBeInTheDocument();
  });
});
