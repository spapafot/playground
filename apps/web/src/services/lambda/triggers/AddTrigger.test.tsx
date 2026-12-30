import { fireEvent, screen } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createEventSourceMapping,
  createFunctionDetail,
  functionApiUrl,
  functionPageRoutes,
} from '../lambda-test-data';

const FUNCTION_NAME = 'orders-api';
const ADD_TRIGGER_PATH = `/lambda/functions/${FUNCTION_NAME}/add/trigger`;
const PUSH_URL = functionApiUrl(FUNCTION_NAME, '/push-triggers');
const MAPPINGS_URL = functionApiUrl(FUNCTION_NAME, '/event-source-mappings');
const REGION_ACCOUNT = 'us-east-1:000000000000';
const detail = createFunctionDetail(FUNCTION_NAME);

function mockAddTrigger(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    ...functionPageRoutes(detail),
    [`POST ${PUSH_URL}`]: { status: 204 },
    [`POST ${MAPPINGS_URL}`]: {
      status: 201,
      body: { eventSourceMapping: createEventSourceMapping('orders') },
    },
    ...extraRoutes,
  });
}

async function chooseSource(user: UserEvent, name: RegExp): Promise<void> {
  renderApp(ADD_TRIGGER_PATH);
  await user.click(await screen.findByRole('button', { name: /^Trigger source/ }));
  await user.click(screen.getByRole('option', { name }));
}

async function add(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Add' }));
}

function successText(name: string): string {
  return `The trigger ${name} was successfully added to function ${FUNCTION_NAME}.`;
}

/** For a trigger whose "Activate trigger" stays off, as it is at first. */
function inactiveText(name: string): string {
  return `${successText(name)} The trigger is in a disabled state.`;
}

describe('AddTriggerPage', () => {
  it('should keep Add disabled until a source is chosen', async () => {
    // Arrange
    mockAddTrigger();

    // Act
    renderApp(ADD_TRIGGER_PATH);

    // Assert
    expect(await screen.findByRole('button', { name: 'Add' })).toBeDisabled();
  });

  it('should create an HTTP API with the default name and stage', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAddTrigger();
    await chooseSource(user, /API Gateway/);

    // Act
    await user.click(screen.getByRole('button', { name: /^Security/ }));
    await user.click(screen.getByRole('option', { name: /^Open/ }));
    await add(user);

    // Assert
    expect(await screen.findByText(successText(`${FUNCTION_NAME}-API`))).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', PUSH_URL)).toEqual([
      {
        source: 'apigateway',
        security: 'OPEN',
        api: {
          newApi: {
            type: 'HTTP',
            name: `${FUNCTION_NAME}-API`,
            stage: 'default',
            cors: false,
            detailedMetrics: false,
          },
        },
      },
    ]);
  });

  it('should offer an API key for a REST API only', async () => {
    // Arrange
    const user = userEvent.setup();
    mockAddTrigger();
    await chooseSource(user, /API Gateway/);
    await user.click(screen.getByRole('button', { name: /^Security/ }));
    expect(screen.queryByRole('option', { name: /^API key/ })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');

    // Act
    await user.click(screen.getByRole('radio', { name: /REST API/ }));
    await user.click(screen.getByRole('button', { name: /^Security/ }));

    // Assert
    expect(screen.getByRole('option', { name: /^API key/ })).toBeInTheDocument();
  });

  it('should connect a stage of an existing API', async () => {
    // Arrange
    const user = userEvent.setup();
    const api = { id: 'abc123', name: 'shop', type: 'HTTP', stages: ['prod', 'test'] };
    const fetchMock = mockAddTrigger({ '/api/lambda/apis': { body: { apis: [api] } } });
    await chooseSource(user, /API Gateway/);

    // Act
    await user.click(screen.getByRole('radio', { name: 'Use existing API' }));
    await user.click(screen.getByRole('button', { name: /^Existing API/ }));
    await user.click(await screen.findByRole('option', { name: /shop/ }));
    await user.click(screen.getByRole('button', { name: /^Security/ }));
    await user.click(screen.getByRole('option', { name: /^IAM/ }));
    await add(user);

    // Assert
    expect(await screen.findByText(successText('shop'))).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', PUSH_URL)).toEqual([
      { source: 'apigateway', security: 'AWS_IAM', api: { apiId: 'abc123', stage: 'prod' } },
    ]);
  });

  it('should ask for the recursive invocation acknowledgement before it adds a bucket', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAddTrigger();
    await chooseSource(user, /^S3/);
    await user.type(screen.getByRole('combobox', { name: 'Bucket' }), 'arn:aws:s3:::uploads');

    // Act
    await add(user);
    expect(screen.getByText('Select the check box to continue.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', PUSH_URL)).toEqual([]);
    await user.click(screen.getByRole('checkbox'));
    await add(user);

    // Assert
    expect(await screen.findByText(successText('uploads'))).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', PUSH_URL)).toEqual([
      { source: 's3', bucketArn: 'arn:aws:s3:::uploads', events: ['s3:ObjectCreated:*'] },
    ]);
  });

  it('should subscribe the function to an SNS topic', async () => {
    // Arrange
    const user = userEvent.setup();
    const topicArn = `arn:aws:sns:${REGION_ACCOUNT}:alerts`;
    const fetchMock = mockAddTrigger();
    await chooseSource(user, /^SNS/);

    // Act
    await user.type(screen.getByRole('combobox', { name: 'SNS topic' }), topicArn);
    await add(user);

    // Assert
    expect(await screen.findByText(successText('alerts'))).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', PUSH_URL)).toEqual([{ source: 'sns', topicArn }]);
  });

  it('should create an EventBridge rule with a schedule', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAddTrigger();
    await chooseSource(user, /^EventBridge/);

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Rule name' }), 'every-hour');
    await user.click(screen.getByRole('radio', { name: 'Schedule expression' }));
    await user.type(screen.getByRole('textbox', { name: 'Schedule expression' }), 'rate(1 hour)');
    await add(user);

    // Assert
    expect(await screen.findByText(successText('every-hour'))).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', PUSH_URL)).toEqual([
      {
        source: 'eventbridge',
        rule: { newRule: { name: 'every-hour', scheduleExpression: 'rate(1 hour)' } },
      },
    ]);
  });

  it('should create an AWS IoT rule with a query statement', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAddTrigger();
    await chooseSource(user, /^AWS IoT/);

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Rule name' }), 'sensor_readings');
    await user.type(
      screen.getByRole('textbox', { name: 'Rule query statement' }),
      "SELECT * FROM 'sensors/#'",
    );
    await add(user);

    // Assert
    expect(await screen.findByText(successText('sensor_readings'))).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', PUSH_URL)).toEqual([
      {
        source: 'iot',
        rule: { newRule: { name: 'sensor_readings', sql: "SELECT * FROM 'sensors/#'" } },
      },
    ]);
  });

  it('should add the function to an existing AWS IoT rule', async () => {
    // Arrange
    const user = userEvent.setup();
    const ruleArn = `arn:aws:iot:${REGION_ACCOUNT}:rule/sensor_readings`;
    const fetchMock = mockAddTrigger({
      '/api/lambda/resource-options/iot-rules': {
        body: { options: [{ arn: ruleArn, name: 'sensor_readings' }] },
      },
    });
    await chooseSource(user, /^AWS IoT/);

    // Act
    await user.click(screen.getByRole('radio', { name: 'Existing rules' }));
    await user.click(screen.getByRole('combobox', { name: 'Existing rules' }));
    await user.click(await screen.findByRole('option', { name: /sensor_readings/ }));
    await add(user);

    // Assert
    expect(await screen.findByText(successText('sensor_readings'))).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', PUSH_URL)).toEqual([
      { source: 'iot', rule: { ruleArn } },
    ]);
  });

  it('should create an EventBridge Scheduler schedule with a payload', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAddTrigger();
    await chooseSource(user, /^Scheduler/);

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Schedule name' }), 'nightly');
    await user.type(screen.getByRole('textbox', { name: 'Schedule expression' }), 'every day');
    await add(user);
    expect(
      screen.getByText('Enter a rate(...), cron(...) or at(...) expression.'),
    ).toBeInTheDocument();
    await user.clear(screen.getByRole('textbox', { name: 'Schedule expression' }));
    await user.type(screen.getByRole('textbox', { name: 'Schedule expression' }), 'rate(1 day)');
    fireEvent.change(screen.getByLabelText('Payload'), { target: { value: '{"job":"nightly"}' } });
    await add(user);

    // Assert
    expect(await screen.findByText(successText('nightly'))).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', PUSH_URL)).toEqual([
      {
        source: 'scheduler',
        name: 'nightly',
        scheduleExpression: 'rate(1 day)',
        payload: '{"job":"nightly"}',
      },
    ]);
  });

  it("should refuse the function's own log group", async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAddTrigger();
    await chooseSource(user, /CloudWatch Logs/);
    const logGroup = screen.getByRole('combobox', { name: 'Log group' });
    await user.type(screen.getByRole('textbox', { name: 'Filter name' }), 'errors');
    await user.type(logGroup, `arn:aws:logs:${REGION_ACCOUNT}:log-group:/aws/lambda/orders-api:*`);

    // Act
    await add(user);
    expect(screen.getByText(/would invoke itself without end/)).toBeInTheDocument();
    await user.clear(logGroup);
    await user.type(logGroup, `arn:aws:logs:${REGION_ACCOUNT}:log-group:/app/web:*`);
    await add(user);

    // Assert
    expect(await screen.findByText(successText('/app/web'))).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', PUSH_URL)).toEqual([
      { source: 'logs', logGroupName: '/app/web', filterName: 'errors', filterPattern: '' },
    ]);
  });

  it('should add a rule to a load balancer listener', async () => {
    // Arrange
    const user = userEvent.setup();
    const listenerArn = `arn:aws:elasticloadbalancing:${REGION_ACCOUNT}:listener/app/shop/1/2`;
    const fetchMock = mockAddTrigger();
    await chooseSource(user, /Application Load Balancer/);

    // Act
    await user.type(screen.getByRole('combobox', { name: 'Listener' }), listenerArn);
    await user.type(screen.getByRole('textbox', { name: 'Path' }), '/orders');
    await add(user);

    // Assert
    expect(await screen.findByText(successText('shop'))).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', PUSH_URL)).toEqual([
      { source: 'elasticloadbalancing', listenerArn, path: '/orders' },
    ]);
  });

  it('should read a DynamoDB stream from the trim horizon', async () => {
    // Arrange
    const user = userEvent.setup();
    const streamArn = `arn:aws:dynamodb:${REGION_ACCOUNT}:table/orders/stream/2026-01-01T00:00:00.000`;
    const fetchMock = mockAddTrigger();
    await chooseSource(user, /DynamoDB/);

    // Act
    await user.type(screen.getByRole('combobox', { name: 'DynamoDB table' }), streamArn);
    await user.click(screen.getByRole('button', { name: /^Starting position/ }));
    expect(screen.queryByRole('option', { name: 'At timestamp' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: 'Trim horizon' }));
    await user.click(screen.getByRole('checkbox', { name: /Activate trigger/ }));
    await add(user);

    // Assert
    expect(await screen.findByText(successText('orders'))).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', MAPPINGS_URL)).toEqual([
      expect.objectContaining({
        eventSourceArn: streamArn,
        enabled: true,
        batchSize: 100,
        startingPosition: 'TRIM_HORIZON',
        maximumRetryAttempts: -1,
      }),
    ]);
  });

  it('should read a data stream that was chosen from the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const streamArn = `arn:aws:kinesis:${REGION_ACCOUNT}:stream/orders`;
    const fetchMock = mockAddTrigger({
      '/api/kinesis/streams': {
        body: { streams: [{ name: 'orders', arn: streamArn, status: 'ACTIVE' }] },
      },
    });
    await chooseSource(user, /Kinesis/);

    // Act
    await user.click(screen.getByRole('combobox', { name: 'Kinesis stream' }));
    await user.click(await screen.findByRole('option', { name: /^orders/ }));
    await add(user);

    // Assert
    expect(await screen.findByText(inactiveText('orders'))).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', MAPPINGS_URL)).toEqual([
      expect.objectContaining({ eventSourceArn: streamArn, startingPosition: 'LATEST' }),
    ]);
  });

  it.each([
    { title: 'is not in the list', list: { body: { streams: [] } } },
    {
      title: 'cannot be looked up',
      list: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Gone.') },
    },
  ])('should take the typed ARN of a data stream that $title', async ({ list }) => {
    // Arrange
    const user = userEvent.setup();
    const streamArn = `arn:aws:kinesis:${REGION_ACCOUNT}:stream/elsewhere`;
    const fetchMock = mockAddTrigger({ '/api/kinesis/streams': list });
    await chooseSource(user, /Kinesis/);

    // Act
    await user.type(screen.getByRole('combobox', { name: 'Kinesis stream' }), streamArn);
    await add(user);

    // Assert
    expect(await screen.findByText(inactiveText('elsewhere'))).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', MAPPINGS_URL)).toEqual([
      expect.objectContaining({ eventSourceArn: streamArn }),
    ]);
  });

  it('should ask for the queue and the secret of an MQ broker', async () => {
    // Arrange
    const user = userEvent.setup();
    const brokerArn = `arn:aws:mq:${REGION_ACCOUNT}:broker:rabbit:b-1`;
    const secretArn = `arn:aws:secretsmanager:${REGION_ACCOUNT}:secret:rabbit-a1b2c3`;
    const fetchMock = mockAddTrigger();
    await chooseSource(user, /Amazon MQ/);
    await user.type(screen.getByRole('textbox', { name: 'Amazon MQ broker' }), brokerArn);

    // Act
    await add(user);
    expect(screen.getByText('Enter a queue name.')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Queue name' }), 'orders');
    await user.type(screen.getByRole('textbox', { name: 'Source access secret ARN' }), secretArn);
    await add(user);

    // Assert
    expect(await screen.findByText(new RegExp(successText('rabbit')))).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', MAPPINGS_URL)).toEqual([
      {
        eventSourceArn: brokerArn,
        enabled: false,
        batchSize: 100,
        maximumBatchingWindowInSeconds: 0,
        queue: 'orders',
        credentialsSecretArn: secretArn,
      },
    ]);
  });
});
