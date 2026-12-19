import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  mockApi,
  renderApp,
  type MockApiResponse,
} from '../../../../test/test-utils';
import { cloudwatchApiUrls, TOPIC_ARN } from '../../cloudwatch-test-data';
import { createLogGroupSummary } from '../../logs/logs-test-data';
import { createLogAlarm, LOG_ALARM_ROLE_ARN } from './log-alarm-test-data';

const ALARM_NAME = 'orders-errors';
const LOG_ALARMS_URL = '/api/cloudwatch/log-alarms';
const QUERY = 'fields @timestamp, @message | filter @message like /ERROR/';

function mockWizardApi(createResponse: MockApiResponse) {
  return mockApi({
    [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
    '/api/cloudwatch/log-groups': { body: { logGroups: [createLogGroupSummary('/orders/api')] } },
    [cloudwatchApiUrls.snsTopics]: { body: { topics: [{ name: 'alerts', arn: TOPIC_ARN }] } },
    [`POST ${LOG_ALARMS_URL}`]: createResponse,
  });
}

async function fillQueryStep(user: ReturnType<typeof userEvent.setup>, query: string) {
  await user.click(await screen.findByRole('radio', { name: /Logs/ }));
  await user.click(screen.getByRole('button', { name: /Log groups/ }));
  await user.click(await screen.findByRole('option', { name: '/orders/api' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Query' }), { target: { value: query } });
  await user.type(screen.getByRole('textbox', { name: 'Threshold value' }), '5');
}

describe('Create alarm with the Logs data source', () => {
  it('should refuse a query with stats and create the alarm with a new role', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWizardApi({
      status: 201,
      body: { alarm: createLogAlarm(ALARM_NAME) },
    });
    renderApp('/cloudwatch/alarms/create');

    // Act: step 1, first with a query of its own stats
    await fillQueryStep(user, `${QUERY} | stats count(*) as errors`);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText(/Remove the stats command/)).toBeVisible();
    fireEvent.change(screen.getByRole('textbox', { name: 'Query' }), { target: { value: QUERY } });
    await user.click(screen.getByRole('button', { name: 'Next' }));
    // Step 2: log alarms take no Auto Scaling or EC2 actions
    await user.click(await screen.findByRole('button', { name: 'Add notification' }));
    expect(screen.queryByRole('button', { name: 'Add Auto Scaling action' })).toBeNull();
    await user.click(screen.getByRole('button', { name: /SNS topic 1/ }));
    await user.click(await screen.findByRole('option', { name: /alerts/ }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    // Step 3
    await user.type(await screen.findByRole('textbox', { name: 'Alarm name' }), ALARM_NAME);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    // Step 4
    expect(await screen.findByText('Every 5 minutes')).toBeInTheDocument();
    expect(screen.getByText('count(*) > 5')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create alarm' }));

    // Assert
    expect(await screen.findByText(`Successfully created alarm ${ALARM_NAME}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', LOG_ALARMS_URL)).toEqual([
      {
        name: ALARM_NAME,
        queryString: QUERY,
        logGroupNames: ['/orders/api'],
        role: { newRoleName: expect.stringMatching(/^CloudWatchLogAlarmRole_\w+$/) },
        scheduleExpression: 'rate(5 minutes)',
        startTimeOffset: 300,
        endTimeOffset: 0,
        aggregationExpression: 'count(*)',
        queryResultsToEvaluate: 1,
        queryResultsToAlarm: 1,
        threshold: 5,
        comparisonOperator: 'GreaterThanThreshold',
        treatMissingData: 'missing',
        alarmActions: [TOPIC_ARN],
        okActions: [],
        insufficientDataActions: [],
      },
    ]);
  });

  it('should show a taken role name on the role field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockWizardApi({
      status: 400,
      body: errorBody(
        'ValidationException',
        'A role named taken-role already exists. Choose it as an existing role or enter another name.',
      ),
    });
    renderApp('/cloudwatch/alarms/create');
    await fillQueryStep(user, QUERY);
    const roleName = screen.getByRole('textbox', { name: 'Service role name' });
    await user.clear(roleName);
    await user.type(roleName, 'taken-role');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await user.type(await screen.findByRole('textbox', { name: 'Alarm name' }), ALARM_NAME);
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create alarm' }));

    // Assert
    expect(
      await screen.findByText(
        'A role named taken-role already exists. Choose it as an existing role or enter another name.',
      ),
    ).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Specify metric and conditions' })).toBeVisible();
  });

  it('should edit a log alarm with its settings and keep its data source', async () => {
    // Arrange
    const user = userEvent.setup();
    const alarm = createLogAlarm(ALARM_NAME, { description: 'Errors' });
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [alarm] } },
      [cloudwatchApiUrls.alarm(ALARM_NAME)]: { body: { alarm } },
      '/api/cloudwatch/log-groups': { body: { logGroups: [createLogGroupSummary('/orders/api')] } },
      '/api/cloudwatch/service-roles': {
        body: {
          roles: [
            {
              name: 'CloudWatchLogAlarmRole_ab12',
              arn: LOG_ALARM_ROLE_ARN,
              servicePrincipals: ['logs.amazonaws.com'],
              createdAt: null,
            },
          ],
        },
      },
      [`PUT ${LOG_ALARMS_URL}/${ALARM_NAME}`]: { body: { alarm } },
    });
    renderApp(`/cloudwatch/alarms/${ALARM_NAME}/edit`);
    expect(await screen.findByRole('radio', { name: /Logs/ })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Query' })).toHaveValue(alarm.logQuery?.queryString);

    // Act
    const threshold = screen.getByRole('textbox', { name: 'Threshold value' });
    await user.clear(threshold);
    await user.type(threshold, '3');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Update alarm' }));

    // Assert
    expect(await screen.findByText(`Successfully updated alarm ${ALARM_NAME}.`)).toBeVisible();
    const [body] = getRequestBodies(fetchMock, 'PUT', `${LOG_ALARMS_URL}/${ALARM_NAME}`);
    expect(body).toMatchObject({
      description: 'Errors',
      role: { roleArn: LOG_ALARM_ROLE_ARN },
      threshold: 3,
      queryResultsToEvaluate: 2,
      queryResultsToAlarm: 1,
    });
  });
});
