import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { cloudwatchApiUrls } from '../cloudwatch-test-data';
import { createRule, telemetryApiUrls } from './telemetry-test-data';

const CREATE_PATH = '/cloudwatch/ingestion/rules/create';

async function choose(user: ReturnType<typeof userEvent.setup>, label: string, option: string) {
  await user.click(screen.getByRole('button', { name: new RegExp(`^${label}`) }));
  await user.click(await screen.findByRole('option', { name: new RegExp(`^${option}`) }));
}

describe('TelemetryRuleFormPage', () => {
  it('should show plain messages for missing fields and create nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [telemetryApiUrls.rules]: { body: { rules: [] } },
    });
    renderApp(CREATE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create rule' }));

    // Assert
    expect(screen.getByText('Enter a rule name.')).toBeVisible();
    expect(screen.getByText('Choose a resource type.')).toBeVisible();
    expect(screen.getByText('Choose a telemetry type.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', telemetryApiUrls.rules)).toEqual([]);
  });

  it('should create a VPC flow logs rule with its destination', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [telemetryApiUrls.rules]: { body: { rules: [] } },
      [`POST ${telemetryApiUrls.rules}`]: { status: 201, body: { rule: createRule('vpc-logs') } },
    });
    renderApp(CREATE_PATH);
    await user.type(await screen.findByRole('textbox', { name: 'Rule name' }), 'vpc-logs');
    await choose(user, 'Resource type', 'VPC');
    await choose(user, 'Telemetry type', 'Logs');
    await user.type(screen.getByRole('textbox', { name: /Log group name/ }), '/aws/vpc');
    await choose(user, 'Retention', '1 week');
    await choose(user, 'Traffic type', 'Reject');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create rule' }));

    // Assert
    expect(await screen.findByText('Enablement rule vpc-logs was created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', telemetryApiUrls.rules)).toEqual([
      {
        name: 'vpc-logs',
        resourceType: 'AWS::EC2::VPC',
        telemetryType: 'Logs',
        sourceTypes: [],
        destination: {
          logGroupPattern: '/aws/vpc',
          retentionInDays: 7,
          vpcFlowLogs: { trafficType: 'REJECT', maxAggregationInterval: 600 },
        },
        selectionCriteria: '',
      },
    ]);
  });

  it('should put a taken name on the name field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [telemetryApiUrls.rules]: { body: { rules: [] } },
      [`POST ${telemetryApiUrls.rules}`]: {
        status: 409,
        body: errorBody('ConflictException', 'Telemetry Rule already exists.'),
      },
    });
    renderApp(CREATE_PATH);
    await user.type(await screen.findByRole('textbox', { name: 'Rule name' }), 'taken');
    await choose(user, 'Resource type', 'Lambda function');
    await choose(user, 'Telemetry type', 'Traces');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create rule' }));

    // Assert
    expect(await screen.findByText('A rule with this name already exists.')).toBeVisible();
  });

  it('should load a rule, keep its name and save the changed settings', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [telemetryApiUrls.rules]: { body: { rules: [createRule('vpc-logs')] } },
      [telemetryApiUrls.rule('vpc-logs')]: { body: { rule: createRule('vpc-logs') } },
      [`PUT ${telemetryApiUrls.rule('vpc-logs')}`]: { body: { rule: createRule('vpc-logs') } },
    });
    renderApp('/cloudwatch/ingestion/rules/vpc-logs/edit');
    expect(await screen.findByRole('heading', { level: 1, name: 'Edit vpc-logs' })).toBeVisible();
    expect(screen.queryByRole('textbox', { name: 'Rule name' })).toBeNull();

    // Act
    await choose(user, 'Retention', '1 month');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Enablement rule vpc-logs was updated.')).toBeVisible();
    const [body] = getRequestBodies(fetchMock, 'PUT', telemetryApiUrls.rule('vpc-logs'));
    expect(body).toMatchObject({
      resourceType: 'AWS::EC2::VPC',
      sourceTypes: ['VPC_FLOW_LOGS'],
      destination: { retentionInDays: 30, logGroupPattern: '/aws/vpc/<resourceId>' },
    });
  });

  it('should show a not-found state for a missing rule', async () => {
    // Arrange
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [telemetryApiUrls.rule('gone')]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Rule not found.'),
      },
    });

    // Act
    renderApp('/cloudwatch/ingestion/rules/gone/edit');

    // Assert
    expect(await screen.findByText('Enablement rule not found')).toBeVisible();
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: 'View enablement rules' }),
    ).toBeVisible();
  });
});
