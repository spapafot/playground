import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { allMetrics, cloudwatchApiUrls, createSeries } from '../../cloudwatch-test-data';
import {
  createMetricFilter,
  createSettingsDetail,
  logSettingsApiUrls,
} from '../log-group/settings/log-settings-test-data';
import { logEventsApiUrl } from '../logs-api';
import {
  createLogEvent,
  createLogGroupDetail,
  createLogStream,
  LAMBDA_GROUP_NAME,
  logsApiUrls,
} from '../logs-test-data';

const ENCODED_GROUP = encodeURIComponent(LAMBDA_GROUP_NAME);
const CREATE_PATH = `/cloudwatch/log-groups/${ENCODED_GROUP}/metric-filters/create`;
const STREAM = '2026/12/19/[$LATEST]abc';
const TEST_EVENT_LIMIT = 50;

function mockGroup(extra: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [`GET ${logsApiUrls.logGroup(LAMBDA_GROUP_NAME)}`]: {
      body: { logGroup: createLogGroupDetail(LAMBDA_GROUP_NAME) },
    },
    [logsApiUrls.logStreams(LAMBDA_GROUP_NAME)]: {
      body: { logStreams: [createLogStream(STREAM)], nextToken: null },
    },
    ...extra,
  });
}

describe('metric filter tools', () => {
  it('should test the pattern against the events of a log stream', async () => {
    // Arrange
    const user = userEvent.setup();
    const eventsUrl = `/api${logEventsApiUrl(LAMBDA_GROUP_NAME, STREAM, {
      startFromHead: false,
      limit: TEST_EVENT_LIMIT,
    })}`;
    const fetchMock = mockGroup({
      [eventsUrl]: {
        body: {
          events: [
            createLogEvent('2026-12-19T10:00:00.000Z', 'ERROR disk full'),
            createLogEvent('2026-12-19T10:00:01.000Z', 'INFO ok'),
          ],
          nextForwardToken: null,
          nextBackwardToken: null,
        },
      },
      [`POST ${logSettingsApiUrls.metricFilterTest}`]: {
        body: { matches: [{ eventNumber: 1, message: 'ERROR disk full', extractedValues: {} }] },
      },
    });

    // Act
    renderApp(`${CREATE_PATH}?filterPattern=ERROR`);
    await user.click(await screen.findByRole('button', { name: /Select log data to test/ }));
    await user.click(await screen.findByRole('option', { name: STREAM }));
    expect(await screen.findByRole('textbox', { name: 'Log event messages' })).toHaveValue(
      'ERROR disk full\nINFO ok',
    );
    await user.click(screen.getByRole('button', { name: 'Test pattern' }));

    // Assert
    expect(await screen.findByText('Results (1 of 2 matched)')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', logSettingsApiUrls.metricFilterTest)).toEqual([
      { filterPattern: 'ERROR', logEventMessages: ['ERROR disk full', 'INFO ok'] },
    ]);
  });

  it('should open Create alarm with the filter metric selected', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup({
      [logSettingsApiUrls.settings(LAMBDA_GROUP_NAME)]: {
        body: { settings: createSettingsDetail(LAMBDA_GROUP_NAME) },
      },
      [`GET ${logSettingsApiUrls.metricFilters(LAMBDA_GROUP_NAME)}`]: {
        body: {
          metricFilters: [
            createMetricFilter('errors', { metricNamespace: 'Orders', metricName: 'Errors' }),
          ],
        },
      },
      [cloudwatchApiUrls.metrics]: { body: { metrics: allMetrics } },
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('Errors')] } },
    });

    // Act
    renderApp(`/cloudwatch/log-groups/${ENCODED_GROUP}?tab=metric-filters`);
    await user.click(await screen.findByRole('radio', { name: /errors/ }));
    await user.click(screen.getByRole('button', { name: 'Create alarm' }));

    // Assert
    expect(await screen.findByText('Use a value as a threshold')).toBeInTheDocument();
    expect(screen.getByText('Orders')).toBeInTheDocument();
  });
});
