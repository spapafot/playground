import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createEventBusSummary,
  createQueueOption,
  createRuleDetail,
  EVENTBRIDGE_API_PATH,
  ruleApiPath,
} from '../eventbridge-test-data';

const RULE_API_PATH = ruleApiPath('orders-bus', 'order-created');
const EDIT_RULE_PATH = '/eventbridge/rules/orders-bus/order-created/edit';
const QUEUE_ARN = 'arn:aws:sqs:us-east-1:000000000000:orders';

const rule = createRuleDetail({
  eventBusName: 'orders-bus',
  description: 'New orders',
  tags: { team: 'checkout' },
});

function mockEditApi(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [`${EVENTBRIDGE_API_PATH}/buses`]: {
      body: {
        eventBuses: [createEventBusSummary(), createEventBusSummary({ name: 'orders-bus' })],
      },
    },
    '/api/sqs/queues': { body: { queues: [createQueueOption('orders')] } },
    [RULE_API_PATH]: { body: { rule } },
    ...extraRoutes,
  });
}

describe('EditRulePage', () => {
  it('should prefill the rule and lock its name and event bus', async () => {
    // Arrange
    mockEditApi();

    // Act
    renderApp(EDIT_RULE_PATH);

    // Assert
    const nameInput = await screen.findByPlaceholderText('Enter rule name');
    expect(nameInput).toHaveValue('order-created');
    expect(nameInput).toBeDisabled();
    expect(screen.getByDisplayValue('New orders')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /orders-bus/ })).toBeDisabled();
  });

  it('should open at the targets step when the step query asks for it', async () => {
    // Arrange
    mockEditApi();

    // Act
    renderApp(`${EDIT_RULE_PATH}?step=3`);

    // Assert
    expect(await screen.findByRole('button', { name: /Target type 1/ })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'SQS queue' })).toHaveValue(QUEUE_ARN);
  });

  it('should send the whole rule with its kept target ID when updated', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditApi({
      [`PUT ${RULE_API_PATH}`]: { body: { arn: rule.arn } },
    });
    renderApp(`${EDIT_RULE_PATH}?step=5`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Update rule' }));

    // Assert
    expect(
      await screen.findByText('Rule order-created was updated successfully.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', RULE_API_PATH)).toEqual([
      {
        description: 'New orders',
        state: 'ENABLED',
        eventPattern: '{"source":["my.application"]}',
        targets: [
          {
            id: 'Target1',
            arn: QUEUE_ARN,
            maximumRetryAttempts: 185,
            maximumEventAgeInSeconds: 86_400,
          },
        ],
        tags: { team: 'checkout' },
      },
    ]);
  });

  it('should show the not-found state for a rule that does not exist', async () => {
    // Arrange
    mockEditApi({
      [RULE_API_PATH]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Rule order-created does not exist.'),
      },
    });

    // Act
    renderApp(EDIT_RULE_PATH);

    // Assert
    expect(await screen.findByText('Rule not found')).toBeInTheDocument();
    expect(
      screen.getByText(/Rule order-created doesn't exist on event bus orders-bus\./),
    ).toBeInTheDocument();
  });
});
