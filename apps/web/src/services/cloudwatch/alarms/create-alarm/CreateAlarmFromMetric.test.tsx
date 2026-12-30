import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { allMetrics, cloudwatchApiUrls, createSeries } from '../../cloudwatch-test-data';
import { alarmPaths } from '../alarm-paths';

describe('Create alarm from a metric in the address', () => {
  it('should start with the metric the link names selected', async () => {
    // Arrange
    mockApi({
      [cloudwatchApiUrls.metrics]: { body: { metrics: allMetrics } },
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('Errors')] } },
    });

    // Act
    renderApp(alarmPaths.createAlarmForMetric('Orders/Logs', 'OrderErrors'));

    // Assert
    expect(await screen.findByText('Use a value as a threshold')).toBeInTheDocument();
    expect(screen.getByText('Orders/Logs')).toBeInTheDocument();
    expect(screen.getByText('OrderErrors')).toBeInTheDocument();
  });

  it('should watch the metric with the dimensions of the link', async () => {
    // Arrange
    const fetchMock = mockApi({
      [cloudwatchApiUrls.metrics]: { body: { metrics: allMetrics } },
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('Status')] } },
    });

    const dimensions = [
      { name: 'Order.Id', value: 'a=b&c' },
      { name: 'Stage', value: 'prod' },
    ];

    // Act
    renderApp(alarmPaths.createAlarmForMetric('Orders/Shop', 'Status', dimensions));

    // Assert
    expect(await screen.findByText('Use a value as a threshold')).toBeInTheDocument();
    expect(screen.getByText('Order.Id')).toBeInTheDocument();
    expect(screen.getByText('a=b&c')).toBeInTheDocument();
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.metricData)[0]).toMatchObject({
        queries: [{ metricName: 'Status', dimensions }],
      }),
    );
  });
});
