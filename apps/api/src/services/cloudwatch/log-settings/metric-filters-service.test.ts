import {
  CloudWatchLogsClient,
  DescribeMetricFiltersCommand,
  PutMetricFilterCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createMetricFiltersService, toMetricFilter } from './metric-filters-service.js';
import { GROUP_NAME, createTestClients } from './test-clients.js';

const logsMock = mockClient(CloudWatchLogsClient);
const service = createMetricFiltersService(createTestClients());

const INPUT = {
  name: 'errors',
  filterPattern: 'ERROR',
  metricNamespace: 'Orders',
  metricName: 'ErrorCount',
  metricValue: '1',
};

function sdkFilter(name: string) {
  return {
    filterName: name,
    logGroupName: GROUP_NAME,
    filterPattern: 'ERROR',
    creationTime: Date.UTC(2026, 11, 1),
    metricTransformations: [
      { metricNamespace: 'Orders', metricName: 'ErrorCount', metricValue: '1', defaultValue: 0 },
    ],
  };
}

describe('metric filters service', () => {
  beforeEach(() => logsMock.reset());

  it('should map a filter with its first transformation', () => {
    expect(toMetricFilter(sdkFilter('errors'))).toEqual({
      name: 'errors',
      logGroupName: GROUP_NAME,
      filterPattern: 'ERROR',
      metricNamespace: 'Orders',
      metricName: 'ErrorCount',
      metricValue: '1',
      defaultValue: 0,
      unit: null,
      dimensions: {},
      applyOnTransformedLogs: false,
      creationTime: '2026-12-01T00:00:00.000Z',
    });
  });

  it('should refuse a create whose name is taken instead of overwriting the filter', async () => {
    // Arrange
    logsMock.on(DescribeMetricFiltersCommand).resolves({ metricFilters: [sdkFilter('errors')] });

    // Act
    const creating = service.createMetricFilter(GROUP_NAME, INPUT);

    // Assert
    await expect(creating).rejects.toMatchObject({ $metadata: { httpStatusCode: 409 } });
    expect(logsMock.commandCalls(PutMetricFilterCommand)).toHaveLength(0);
  });

  it('should leave the default value out when the metric has dimensions', async () => {
    // Arrange
    logsMock
      .on(DescribeMetricFiltersCommand)
      .resolvesOnce({ metricFilters: [] })
      .resolves({ metricFilters: [sdkFilter('errors')] });
    logsMock.on(PutMetricFilterCommand).resolves({});

    // Act
    await service.createMetricFilter(GROUP_NAME, {
      ...INPUT,
      defaultValue: 0,
      dimensions: { Service: '$.service' },
    });

    // Assert
    const [transformation] =
      logsMock.commandCalls(PutMetricFilterCommand)[0]?.args[0].input.metricTransformations ?? [];
    expect(transformation).toMatchObject({ dimensions: { Service: '$.service' } });
    expect(transformation?.defaultValue).toBeUndefined();
  });

  it('should answer not found when an edited filter no longer exists', async () => {
    logsMock.on(DescribeMetricFiltersCommand).resolves({ metricFilters: [] });

    await expect(service.updateMetricFilter(GROUP_NAME, 'errors', INPUT)).rejects.toMatchObject({
      $metadata: { httpStatusCode: 404 },
    });
  });
});
