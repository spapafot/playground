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
const STEP_COUNT = 5;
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

  it('should send the edited rule with the one it was opened with', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditApi({
      [`PUT ${RULE_API_PATH}`]: { body: { arn: rule.arn } },
    });
    renderApp(EDIT_RULE_PATH);
    const description = await screen.findByDisplayValue('New orders');
    await user.clear(description);
    await user.type(description, 'Paid orders');

    // Act
    for (let step = 1; step < STEP_COUNT; step += 1) {
      await user.click(screen.getByRole('button', { name: 'Next' }));
    }
    await user.click(await screen.findByRole('button', { name: 'Update rule' }));

    // Assert
    const loaded = {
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
    };
    expect(
      await screen.findByText('Rule order-created was updated successfully.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', RULE_API_PATH)).toEqual([
      { ...loaded, description: 'Paid orders', loaded },
    ]);
  });

  it('should send nothing for an unchanged rule and keep its AWS tags out of the form', async () => {
    // Arrange
    const user = userEvent.setup();
    const tags = { team: 'checkout', 'aws:cloudformation:stack-name': 'orders' };
    const fetchMock = mockEditApi({ [RULE_API_PATH]: { body: { rule: { ...rule, tags } } } });
    renderApp(`${EDIT_RULE_PATH}?step=4`);
    expect(await screen.findByText(/aws:cloudformation:stack-name/)).toBeInTheDocument();
    expect(screen.getAllByPlaceholderText('Enter key')).toHaveLength(1);

    // Act
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Update rule' }));

    // Assert
    expect(await screen.findByRole('heading', { name: 'order-created' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', RULE_API_PATH)).toEqual([]);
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
