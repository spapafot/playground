import { fireEvent, screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createEventBusSummary,
  createQueueOption,
  createRuleDetail,
  EVENTBRIDGE_API_PATH,
  eventBusApiPath,
  ruleApiPath,
} from '../eventbridge-test-data';

const CREATE_RULE_PATH = '/eventbridge/rules/create';
const BUSES_API_PATH = `${EVENTBRIDGE_API_PATH}/buses`;
const DEFAULT_RULES_API_PATH = `${eventBusApiPath('default')}/rules`;
const TEST_PATTERN_API_PATH = `${EVENTBRIDGE_API_PATH}/test-event-pattern`;
const QUEUE_ARN = 'arn:aws:sqs:us-east-1:000000000000:orders';
const FIFO_QUEUE_ARN = 'arn:aws:sqs:us-east-1:000000000000:payments.fifo';
const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:orders-handler';

const eventBuses = [createEventBusSummary(), createEventBusSummary({ name: 'orders-bus' })];
const queues = [createQueueOption('orders'), createQueueOption('payments.fifo')];
const lambdaFunctions = [
  { functionName: 'orders-handler', functionArn: FUNCTION_ARN, runtime: 'nodejs22.x' },
];

type Routes = Parameters<typeof mockApi>[0];

function mockWizardApi(extraRoutes: Routes = {}) {
  return mockApi({
    [BUSES_API_PATH]: { body: { eventBuses } },
    '/api/sqs/queues': { body: { queues } },
    '/api/lambda/functions': { body: { functions: lambdaFunctions } },
    [ruleApiPath('default', 'orders-created')]: {
      body: { rule: createRuleDetail({ name: 'orders-created' }) },
    },
    ...extraRoutes,
  });
}

async function fillRuleDetail(user: UserEvent, ruleName: string): Promise<void> {
  await user.type(await screen.findByPlaceholderText('Enter rule name'), ruleName);
}

async function clickNext(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Next' }));
}

async function chooseOption(user: UserEvent, trigger: RegExp, optionName: string) {
  await user.click(await screen.findByRole('button', { name: trigger }));
  await user.click(await screen.findByRole('option', { name: optionName }));
}

/** Picks a resource that the field of the target offers. */
async function chooseResource(user: UserEvent, fieldName: string, resourceName: string) {
  await user.click(await screen.findByRole('combobox', { name: fieldName }));
  await user.click(await screen.findByRole('option', { name: new RegExp(`^${resourceName}`) }));
}

async function goToTargetsStep(user: UserEvent, ruleName = 'orders-created'): Promise<void> {
  await fillRuleDetail(user, ruleName);
  await clickNext(user);
  await screen.findByLabelText('Event pattern');
  await clickNext(user);
  await screen.findByRole('button', { name: /Target type 1/ });
}

describe('CreateRulePage', () => {
  describe('when the user completes every step', () => {
    it('should create the rule with its event pattern and SQS queue target', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi({
        [`POST ${DEFAULT_RULES_API_PATH}`]: {
          status: 201,
          body: {
            arn: 'arn:aws:events:us-east-1:000000000000:rule/orders-created',
            targetError: null,
          },
        },
      });
      renderApp(CREATE_RULE_PATH);
      await goToTargetsStep(user);
      await chooseOption(user, /Target type 1/, 'SQS queue');
      await chooseResource(user, 'SQS queue', 'orders');
      await clickNext(user);
      await clickNext(user);

      // Act
      await screen.findByRole('heading', { name: 'Step 1: Define rule detail' });
      await user.click(screen.getByRole('button', { name: 'Create rule' }));

      // Assert
      expect(
        await screen.findByText('Rule orders-created was created successfully.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', DEFAULT_RULES_API_PATH)).toEqual([
        {
          name: 'orders-created',
          state: 'ENABLED',
          eventPattern: '{"source":["my.application"]}',
          targets: [
            { arn: QUEUE_ARN, maximumRetryAttempts: 185, maximumEventAgeInSeconds: 86_400 },
          ],
        },
      ]);
    });

    it('should report targets that could not be added after the rule was created', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi({
        [`POST ${DEFAULT_RULES_API_PATH}`]: {
          status: 201,
          body: {
            arn: 'arn:aws:events:us-east-1:000000000000:rule/orders-created',
            targetError: 'Queue is gone',
          },
        },
      });
      renderApp(CREATE_RULE_PATH);
      await goToTargetsStep(user);
      await chooseOption(user, /Target type 1/, 'SQS queue');
      await chooseResource(user, 'SQS queue', 'orders');
      await clickNext(user);
      await clickNext(user);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Create rule' }));

      // Assert
      expect(
        await screen.findByText(
          "Rule orders-created was created, but its targets couldn't be added: Queue is gone",
        ),
      ).toBeInTheDocument();
    });

    it('should send the ARN of the Lambda function chosen in the picker', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi({
        [`POST ${DEFAULT_RULES_API_PATH}`]: {
          status: 201,
          body: {
            arn: 'arn:aws:events:us-east-1:000000000000:rule/orders-created',
            targetError: null,
          },
        },
      });
      renderApp(CREATE_RULE_PATH);
      await goToTargetsStep(user);
      await chooseOption(user, /Target type 1/, 'Lambda function');
      await chooseResource(user, 'Lambda function', 'orders-handler');
      await clickNext(user);
      await clickNext(user);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Create rule' }));

      // Assert
      await screen.findByText('Rule orders-created was created successfully.');
      const [body] = getRequestBodies(fetchMock, 'POST', DEFAULT_RULES_API_PATH);
      expect(body).toMatchObject({ targets: [{ arn: FUNCTION_ARN }] });
    });

    it('should send the message group ID of a FIFO queue target', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi({
        [`POST ${DEFAULT_RULES_API_PATH}`]: {
          status: 201,
          body: {
            arn: 'arn:aws:events:us-east-1:000000000000:rule/orders-created',
            targetError: null,
          },
        },
      });
      renderApp(CREATE_RULE_PATH);
      await goToTargetsStep(user);
      await chooseOption(user, /Target type 1/, 'SQS queue');
      await chooseResource(user, 'SQS queue', 'payments.fifo');
      await clickNext(user);
      expect(
        await screen.findByText('Message group ID is required for FIFO queues.'),
      ).toBeInTheDocument();
      await user.type(screen.getByRole('textbox', { name: 'Message group ID 1' }), 'group-1');
      await clickNext(user);
      await clickNext(user);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Create rule' }));

      // Assert
      await screen.findByText('Rule orders-created was created successfully.');
      const [body] = getRequestBodies(fetchMock, 'POST', DEFAULT_RULES_API_PATH);
      expect(body).toMatchObject({
        targets: [{ arn: FIFO_QUEUE_ARN, sqsMessageGroupId: 'group-1' }],
      });
    });
  });

  describe('step validation', () => {
    it('should stay on the first step and show the name error when the name is empty', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi();
      renderApp(CREATE_RULE_PATH);
      await screen.findByPlaceholderText('Enter rule name');

      // Act
      await clickNext(user);

      // Assert
      expect(await screen.findByText('Enter a rule name.')).toBeInTheDocument();
      expect(screen.queryByLabelText('Event pattern')).not.toBeInTheDocument();
    });

    it('should keep the pattern form from going on without an AWS service', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi({
        [`${EVENTBRIDGE_API_PATH}/schema-registries/aws.events/schemas`]: {
          body: { schemas: [] },
        },
      });
      renderApp(CREATE_RULE_PATH);
      await fillRuleDetail(user, 'orders-created');
      await clickNext(user);
      await user.click(await screen.findByRole('radio', { name: /Use pattern form/ }));

      // Act
      await clickNext(user);

      // Assert
      expect(await screen.findByText('Choose an AWS service.')).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: 'Event pattern' })).toHaveAttribute('readonly');
    });

    it('should disable the Schedule rule type on a custom event bus', async () => {
      // Arrange
      mockWizardApi();

      // Act
      renderApp(`${CREATE_RULE_PATH}?bus=orders-bus`);

      // Assert
      expect(await screen.findByRole('radio', { name: /Schedule/ })).toBeDisabled();
      expect(screen.getByText(/Only available on the default event bus./)).toBeInTheDocument();
    });

    it('should show the API conflict under the name field', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi({
        [`POST ${DEFAULT_RULES_API_PATH}`]: {
          status: 409,
          body: errorBody(
            'ResourceAlreadyExistsException',
            'Rule orders-created already exists on event bus default.',
          ),
        },
      });
      renderApp(CREATE_RULE_PATH);
      await goToTargetsStep(user);
      await chooseOption(user, /Target type 1/, 'SQS queue');
      await chooseResource(user, 'SQS queue', 'orders');
      await clickNext(user);
      await clickNext(user);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Create rule' }));

      // Assert
      expect(
        await screen.findByText('Rule orders-created already exists on event bus default.'),
      ).toBeInTheDocument();
      expect(screen.getByPlaceholderText('Enter rule name')).toBeInTheDocument();
    });
  });

  describe('Test pattern', () => {
    it('should show that the sample event matched the pattern', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi({
        [`POST ${TEST_PATTERN_API_PATH}`]: { body: { matches: true } },
      });
      renderApp(CREATE_RULE_PATH);
      await fillRuleDetail(user, 'orders-created');
      await clickNext(user);
      fireEvent.change(await screen.findByLabelText('Event pattern'), {
        target: { value: '{ "detail-type": ["MyDetailType"] }' },
      });

      // Act
      await user.click(screen.getByRole('button', { name: 'Test pattern' }));

      // Assert
      expect(
        await screen.findByText('Sample event matched the event pattern.'),
      ).toBeInTheDocument();
      const [body] = getRequestBodies(fetchMock, 'POST', TEST_PATTERN_API_PATH);
      expect(body).toMatchObject({
        eventPattern: '{"detail-type":["MyDetailType"]}',
        event: { source: 'my.application', 'detail-type': 'MyDetailType', detail: {} },
      });
    });

    it("should show that the sample event didn't match the pattern", async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi({ [`POST ${TEST_PATTERN_API_PATH}`]: { body: { matches: false } } });
      renderApp(CREATE_RULE_PATH);
      await fillRuleDetail(user, 'orders-created');
      await clickNext(user);
      await screen.findByLabelText('Event pattern');

      // Act
      await user.click(screen.getByRole('button', { name: 'Test pattern' }));

      // Assert
      expect(
        await screen.findByText("Sample event didn't match the event pattern."),
      ).toBeInTheDocument();
    });

    it('should show the API message for an invalid event pattern', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi({
        [`POST ${TEST_PATTERN_API_PATH}`]: {
          status: 400,
          body: errorBody(
            'InvalidEventPatternException',
            'Event pattern is not valid. Reason: "source" must be an object or an array',
          ),
        },
      });
      renderApp(CREATE_RULE_PATH);
      await fillRuleDetail(user, 'orders-created');
      await clickNext(user);
      fireEvent.change(await screen.findByLabelText('Event pattern'), {
        target: { value: '{ "source": "my.application" }' },
      });

      // Act
      await user.click(screen.getByRole('button', { name: 'Test pattern' }));

      // Assert
      const alert = await screen.findByText(/"source" must be an object or an array/);
      expect(
        within(alert.closest('[role="alert"]') ?? document.body).getByText('Invalid event pattern'),
      ).toBeInTheDocument();
    });

    it('should disable Test pattern while the pattern is not valid JSON', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi();
      renderApp(CREATE_RULE_PATH);
      await fillRuleDetail(user, 'orders-created');
      await clickNext(user);

      // Act
      fireEvent.change(await screen.findByLabelText('Event pattern'), {
        target: { value: '{ "source": ' },
      });

      // Assert
      expect(screen.getByRole('button', { name: 'Test pattern' })).toBeDisabled();
    });
  });
});
