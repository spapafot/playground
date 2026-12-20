import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  mockApi,
  renderApp,
  type MockApiResponse,
} from '../../../../test/test-utils';
import {
  allMetrics,
  cloudwatchApiUrls,
  createAlarm,
  createSeries,
  CUSTOM_NAMESPACE,
  TOPIC_ARN,
} from '../../cloudwatch-test-data';

const CREATE_PATH = '/cloudwatch/alarms/create';
const ALARM_NAME = 'orders-latency';

function mockWizardApi(
  createResponse: MockApiResponse = { status: 201, body: { alarm: createAlarm(ALARM_NAME) } },
) {
  return mockApi({
    [cloudwatchApiUrls.metrics]: { body: { metrics: allMetrics } },
    [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
    [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('Latency')] } },
    [cloudwatchApiUrls.snsTopics]: { body: { topics: [{ name: 'alerts', arn: TOPIC_ARN }] } },
    [`POST ${cloudwatchApiUrls.alarms}`]: createResponse,
  });
}

async function selectLatencyMetric(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(await screen.findByRole('button', { name: 'Select metric' }));
  const dialog = screen.getByRole('dialog', { name: 'Select metric' });
  expect(
    within(dialog).getByRole('button', { name: 'Select a single metric to continue' }),
  ).toBeDisabled();
  await user.click(await within(dialog).findByRole('link', { name: CUSTOM_NAMESPACE }));
  await user.click(within(dialog).getByRole('link', { name: 'Api' }));
  await user.click(await within(dialog).findByRole('radio', { name: 'Latency' }));
  await user.click(within(dialog).getByRole('button', { name: 'Select metric' }));
}

describe('CreateAlarmPage', () => {
  it('should show the captured step 1 labels and the conditions once a metric is selected', async () => {
    // Arrange
    const user = userEvent.setup();
    mockWizardApi();
    renderApp(CREATE_PATH);
    expect(await screen.findByText('Select the type of data to monitor')).toBeInTheDocument();
    expect(screen.getByText('Monitor CloudWatch metrics')).toBeInTheDocument();
    expect(
      screen.getByText('Use the standard CloudWatch metric selection experience.'),
    ).toBeVisible();
    expect(screen.queryByText('Conditions')).not.toBeInTheDocument();

    // Act
    await selectLatencyMetric(user);

    // Assert
    expect(await screen.findByText('Use a value as a threshold')).toBeInTheDocument();
    expect(screen.getByText('Treat missing data as missing')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('10000')).toBeInTheDocument();
  });

  it('should stay on step 1 while no metric is selected', async () => {
    // Arrange
    const user = userEvent.setup();
    mockWizardApi();
    renderApp(CREATE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Next' }));

    // Assert
    expect(await screen.findByText('Select a metric.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Specify metric and conditions' })).toBeVisible();
  });

  it('should create the alarm from the four steps and return to the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWizardApi();
    renderApp(CREATE_PATH);

    // Act: step 1
    await selectLatencyMetric(user);
    expect(await screen.findByRole('button', { name: 'Edit metric' })).toBeInTheDocument();
    expect(screen.getByText('Whenever Latency is...')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Greater\/Equal/ }));
    await user.type(screen.getByRole('textbox', { name: 'Threshold value' }), '250');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    // Step 2
    await user.click(await screen.findByRole('button', { name: 'Add notification' }));
    await user.click(screen.getByRole('button', { name: /SNS topic 1/ }));
    await user.click(await screen.findByRole('option', { name: /alerts/ }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    // Step 3
    await user.type(await screen.findByRole('textbox', { name: 'Alarm name' }), ALARM_NAME);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    // Step 4
    expect(await screen.findByText('Send a notification to alerts')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create alarm' }));

    // Assert
    expect(await screen.findByText(`Successfully created alarm ${ALARM_NAME}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.alarms)).toEqual([
      {
        name: ALARM_NAME,
        namespace: CUSTOM_NAMESPACE,
        metricName: 'Latency',
        dimensions: [{ name: 'Api', value: 'orders' }],
        statistic: 'Average',
        period: 300,
        evaluationPeriods: 1,
        datapointsToAlarm: 1,
        threshold: 250,
        comparisonOperator: 'GreaterThanOrEqualToThreshold',
        treatMissingData: 'missing',
        alarmActions: [TOPIC_ARN],
        okActions: [],
        insufficientDataActions: [],
      },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: /Alarms/ })).toBeInTheDocument();
  });

  it('should create an anomaly detection alarm with its band width', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWizardApi();
    renderApp(CREATE_PATH);
    await selectLatencyMetric(user);

    // Act
    await user.click(await screen.findByRole('radio', { name: /Anomaly detection/ }));
    expect(screen.queryByRole('textbox', { name: 'Threshold value' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Greater than the band/ }));
    const bandWidth = screen.getByRole('textbox', { name: 'Anomaly detection threshold' });
    await user.clear(bandWidth);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Enter a number greater than 0.')).toBeVisible();
    await user.type(bandWidth, '3');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await user.type(await screen.findByRole('textbox', { name: 'Alarm name' }), ALARM_NAME);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Latency: greater than the band')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create alarm' }));

    // Assert
    await screen.findByText(`Successfully created alarm ${ALARM_NAME}.`);
    const [body] = getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.alarms);
    expect(body).toMatchObject({
      metricName: 'Latency',
      comparisonOperator: 'GreaterThanUpperThreshold',
      anomalyBandWidth: 3,
    });
    expect(body).not.toHaveProperty('threshold');
  });

  it('should report a name that is already taken', async () => {
    // Arrange
    const user = userEvent.setup();
    mockWizardApi({
      status: 409,
      body: errorBody(
        'ResourceAlreadyExistsException',
        'An alarm named orders-latency already exists.',
      ),
    });
    renderApp(CREATE_PATH);
    await selectLatencyMetric(user);
    await user.type(await screen.findByRole('textbox', { name: 'Threshold value' }), '1');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await user.type(await screen.findByRole('textbox', { name: 'Alarm name' }), ALARM_NAME);
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create alarm' }));

    // Assert
    expect(
      await screen.findByText(`An alarm named ${ALARM_NAME} already exists. Enter another name.`),
    ).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Alarm name' })).toHaveValue(ALARM_NAME);
  });

  it('should show a name the list already has on the name field', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cloudwatchApiUrls.metrics]: { body: { metrics: allMetrics } },
      [cloudwatchApiUrls.alarms]: { body: { alarms: [createAlarm(ALARM_NAME)] } },
      [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('Latency')] } },
      [cloudwatchApiUrls.snsTopics]: { body: { topics: [] } },
    });
    renderApp(CREATE_PATH);
    await selectLatencyMetric(user);
    await user.type(await screen.findByRole('textbox', { name: 'Threshold value' }), '1');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Next' }));

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Alarm name' }), ALARM_NAME);
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Assert
    expect(
      await screen.findByText(`An alarm named ${ALARM_NAME} already exists. Enter another name.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.alarms)).toEqual([]);
  });

  it('should send a Systems Manager action and the tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWizardApi();
    renderApp(CREATE_PATH);
    await selectLatencyMetric(user);
    await user.type(await screen.findByRole('textbox', { name: 'Threshold value' }), '1');
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Add Systems Manager action' }));
    await user.click(screen.getByRole('button', { name: /OpsItem category 1/ }));
    await user.click(await screen.findByRole('option', { name: 'Performance' }));
    expect(screen.queryByRole('button', { name: 'Add EC2 action' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.type(await screen.findByRole('textbox', { name: 'Alarm name' }), ALARM_NAME);
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByRole('textbox', { name: /Key/ }), 'team');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(
      await screen.findByText(
        'Systems Manager action: Create an OpsItem with severity 2 and category Performance',
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create alarm' }));

    // Assert
    await screen.findByText(`Successfully created alarm ${ALARM_NAME}.`);
    expect(getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.alarms)).toMatchObject([
      {
        alarmActions: ['arn:aws:ssm:us-east-1:000000000000:opsitem:2#CATEGORY=Performance'],
        tags: { team: '' },
      },
    ]);
  });
});
