import { fireEvent, screen } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createEventBusSummary,
  createQueueOption,
  createRuleDetail,
  createSqsTarget,
  EVENTBRIDGE_API_PATH,
  ruleApiPath,
} from '../eventbridge-test-data';
import type { RuleTarget } from '../eventbridge-types';

const RULE_API_PATH = ruleApiPath('default', 'order-created');
const TARGETS_STEP_PATH = '/eventbridge/rules/default/order-created/edit?step=3';
const ROLES_API_PATH = `${EVENTBRIDGE_API_PATH}/service-roles`;
const QUEUE_ARN = 'arn:aws:sqs:us-east-1:000000000000:orders';
const PROJECT_ARN = 'arn:aws:codebuild:us-east-1:000000000000:project/orders';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/invoke';
const STREAM_ARN = 'arn:aws:kinesis:us-east-1:000000000000:stream/orders';
const FIREHOSE_ARN = 'arn:aws:firehose:us-east-1:000000000000:deliverystream/deleted';
const DESTINATION_ARN = 'arn:aws:events:us-east-1:000000000000:api-destination/orders/4b5a6978';

function mockTargetsApi(
  targets: RuleTarget[] = [createSqsTarget()],
  extraRoutes: Parameters<typeof mockApi>[0] = {},
) {
  return mockApi({
    [`${EVENTBRIDGE_API_PATH}/buses`]: { body: { eventBuses: [createEventBusSummary()] } },
    '/api/sqs/queues': { body: { queues: [createQueueOption('orders')] } },
    [RULE_API_PATH]: { body: { rule: createRuleDetail({ targets }) } },
    [`PUT ${RULE_API_PATH}`]: { body: { arn: 'arn' } },
    [`POST ${ROLES_API_PATH}`]: { status: 201, body: { role: { arn: ROLE_ARN } } },
    ...extraRoutes,
  });
}

async function chooseOption(user: UserEvent, field: RegExp, option: string): Promise<void> {
  await user.click(await screen.findByRole('button', { name: field }));
  await user.click(await screen.findByRole('option', { name: option }));
}

/** From the targets step over tags and review to the update. */
async function saveRule(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await user.click(await screen.findByRole('button', { name: 'Update rule' }));
}

describe('TargetsStep', () => {
  it('should send an input transformer, the retry policy and the dead-letter queue', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTargetsApi();
    renderApp(TARGETS_STEP_PATH);
    await user.click(await screen.findByRole('button', { name: 'Additional settings' }));
    await chooseOption(user, /Configure target input/, 'Input transformer');
    fireEvent.change(screen.getByLabelText('Input path'), {
      target: { value: '{"id": "$.detail.id"}' },
    });
    fireEvent.change(screen.getByLabelText('Template'), { target: { value: '{"order": <id>}' } });
    const retryField = screen.getByRole('spinbutton', { name: 'Retry attempts' });
    await user.clear(retryField);
    await user.type(retryField, '3');
    await user.click(screen.getByRole('radio', { name: /Select an Amazon SQS queue as a DLQ/ }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Dead-letter queue' }), {
      target: { value: `${QUEUE_ARN}-dlq` },
    });

    // Act
    await saveRule(user);

    // Assert
    await screen.findByText('Rule order-created was updated successfully.');
    const [body] = getRequestBodies(fetchMock, 'PUT', RULE_API_PATH);
    expect(body).toMatchObject({
      targets: [
        {
          id: 'Target1',
          arn: QUEUE_ARN,
          input: {
            type: 'transformer',
            paths: { id: '$.detail.id' },
            template: '{"order": <id>}',
          },
          maximumRetryAttempts: 3,
          maximumEventAgeInSeconds: 86_400,
          deadLetterQueueArn: `${QUEUE_ARN}-dlq`,
        },
      ],
    });
  });

  it('should create a role that can reach the target before it saves the rule', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTargetsApi();
    renderApp(TARGETS_STEP_PATH);
    await chooseOption(user, /Target type 1/, 'CodeBuild project');
    fireEvent.change(screen.getByRole('combobox', { name: 'CodeBuild project' }), {
      target: { value: PROJECT_ARN },
    });

    // Act
    await saveRule(user);

    // Assert
    await screen.findByText('Rule order-created was updated successfully.');
    expect(getRequestBodies(fetchMock, 'POST', ROLES_API_PATH)).toEqual([
      {
        roleName: expect.stringMatching(/^Amazon_EventBridge_Invoke_/) as string,
        service: 'events',
        targetArns: [PROJECT_ARN],
        taskDefinitionArns: [],
      },
    ]);
    const [body] = getRequestBodies(fetchMock, 'PUT', RULE_API_PATH);
    expect(body).toMatchObject({ targets: [{ arn: PROJECT_ARN, roleArn: ROLE_ARN }] });
  });

  it('should send to a chosen API destination with its path parameter and a role', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTargetsApi(undefined, {
      [`${EVENTBRIDGE_API_PATH}/api-destinations`]: {
        body: { apiDestinations: [{ name: 'orders', arn: DESTINATION_ARN }] },
      },
    });
    renderApp(TARGETS_STEP_PATH);
    await chooseOption(user, /Target type 1/, 'EventBridge API destination');
    await user.click(screen.getByRole('combobox', { name: 'API destination' }));
    await user.click(await screen.findByRole('option', { name: /orders/ }));
    await user.type(screen.getByRole('textbox', { name: /Path parameters/ }), 'pending');

    // Act
    await saveRule(user);

    // Assert
    await screen.findByText('Rule order-created was updated successfully.');
    expect(getRequestBodies(fetchMock, 'POST', ROLES_API_PATH)).toMatchObject([
      { service: 'events', targetArns: [DESTINATION_ARN] },
    ]);
    const [body] = getRequestBodies(fetchMock, 'PUT', RULE_API_PATH);
    expect(body).toMatchObject({
      targets: [
        {
          arn: DESTINATION_ARN,
          roleArn: ROLE_ARN,
          http: { pathParameters: ['pending'], headers: {}, queryStrings: {} },
        },
      ],
    });
  });

  it('should send to a data stream from the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTargetsApi(undefined, {
      '/api/kinesis/streams': {
        body: { streams: [{ name: 'orders', arn: STREAM_ARN, status: 'ACTIVE' }] },
      },
    });
    renderApp(TARGETS_STEP_PATH);
    await chooseOption(user, /Target type 1/, 'Kinesis data stream');
    await user.click(screen.getByRole('combobox', { name: 'Kinesis stream' }));
    await user.click(await screen.findByRole('option', { name: /orders/ }));

    // Act
    await saveRule(user);

    // Assert
    await screen.findByText('Rule order-created was updated successfully.');
    const [body] = getRequestBodies(fetchMock, 'PUT', RULE_API_PATH);
    expect(body).toMatchObject({ targets: [{ arn: STREAM_ARN, roleArn: ROLE_ARN }] });
  });

  it('should keep a stream that is not in the list and take a typed one without the list', async () => {
    // Arrange: the Firehose stream was deleted, and the data streams can't be listed
    const user = userEvent.setup();
    const firehoseTarget = createSqsTarget({
      arn: FIREHOSE_ARN,
      kind: 'firehose',
      roleArn: ROLE_ARN,
    });
    const fetchMock = mockTargetsApi([firehoseTarget], {
      '/api/firehose/streams': { body: { streams: [] } },
      '/api/kinesis/streams': { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Gone.') },
    });
    renderApp(TARGETS_STEP_PATH);
    expect(await screen.findByRole('combobox', { name: 'Firehose stream' })).toHaveValue(
      FIREHOSE_ARN,
    );
    await user.click(screen.getByRole('button', { name: 'Add another target' }));
    await chooseOption(user, /Target type 2/, 'Kinesis data stream');
    await screen.findByText(/The data streams couldn't be loaded: Gone\. Enter the ARN instead\./);
    fireEvent.change(screen.getByRole('combobox', { name: 'Kinesis stream' }), {
      target: { value: STREAM_ARN },
    });

    // Act
    await saveRule(user);

    // Assert
    await screen.findByText('Rule order-created was updated successfully.');
    const [body] = getRequestBodies(fetchMock, 'PUT', RULE_API_PATH);
    expect(body).toMatchObject({
      targets: [{ id: 'Target1', arn: FIREHOSE_ARN, roleArn: ROLE_ARN }, { arn: STREAM_ARN }],
    });
  });

  it('should create the role only once when the rule is saved at the second try', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTargetsApi(undefined, {
      [`PUT ${RULE_API_PATH}`]: { status: 400, body: errorBody('ValidationException', 'Nope') },
    });
    renderApp(TARGETS_STEP_PATH);
    await user.click(await screen.findByRole('checkbox', { name: /Use execution role/ }));

    // Act
    await saveRule(user);
    await screen.findByText(/Nope/);
    await user.click(screen.getByRole('button', { name: 'Update rule' }));

    // Assert
    await expect.poll(() => getRequestBodies(fetchMock, 'PUT', RULE_API_PATH)).toHaveLength(2);
    expect(getRequestBodies(fetchMock, 'POST', ROLES_API_PATH)).toHaveLength(1);
  });

  it('should open the additional settings when one of them has an error', async () => {
    // Arrange
    const user = userEvent.setup();
    mockTargetsApi([createSqsTarget({ input: { type: 'path', path: '$.detail' } })]);
    renderApp(TARGETS_STEP_PATH);
    await user.click(await screen.findByRole('button', { name: 'Additional settings' }));
    await user.clear(screen.getByRole('textbox', { name: 'Part of the matched event' }));
    await user.click(screen.getByRole('button', { name: 'Additional settings' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Assert
    expect(
      await screen.findByText('Enter a path that starts with "$", for example $.detail.'),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Additional settings' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );

    // The correction must not close the section below the cursor
    await user.type(screen.getByRole('textbox', { name: 'Part of the matched event' }), '$.id');

    expect(screen.getByRole('button', { name: 'Additional settings' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });
});
