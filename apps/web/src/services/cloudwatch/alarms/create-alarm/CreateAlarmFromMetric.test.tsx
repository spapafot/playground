import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../../test/test-utils';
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
});
