import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createRuleDetail,
  createSqsTarget,
  EVENTBRIDGE_API_PATH,
  eventBusApiPath,
  ruleApiPath,
} from '../eventbridge-test-data';
import type { RuleDetail } from '../eventbridge-types';

const RULE_PATH = '/eventbridge/rules/orders/order-created';
const RULE_API_PATH = ruleApiPath('orders', 'order-created');

const patternRule = createRuleDetail({
  name: 'order-created',
  eventBusName: 'orders',
  description: 'New orders',
  eventPattern: '{"source":["my.application"],"detail-type":["OrderCreated"]}',
  targets: [
    createSqsTarget(),
    createSqsTarget({
      id: 'Target2',
      arn: 'arn:aws:sqs:us-east-1:000000000000:orders.fifo',
      sqsMessageGroupId: 'checkout',
      roleArn: 'arn:aws:iam::000000000000:role/invoke',
      input: { type: 'transformer', paths: { id: '$.detail.id' }, template: '"<id>"' },
      deadLetterQueueArn: 'arn:aws:sqs:us-east-1:000000000000:orders-dlq',
    }),
    createSqsTarget({
      id: 'Target3',
      arn: 'arn:aws:lambda:us-east-1:000000000000:function:process-order',
      kind: 'lambda',
    }),
  ],
  tags: { team: 'checkout' },
});

function mockRuleApi(rule: RuleDetail, extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [RULE_API_PATH]: { body: { rule } },
    [`${EVENTBRIDGE_API_PATH}/buses`]: { body: { eventBuses: [] } },
    [`${eventBusApiPath('orders')}/rules`]: { body: { rules: [] } },
    ...extraRoutes,
  });
}

describe('RuleDetailPage', () => {
  describe('when the rule exists', () => {
    it('should show the rule details', async () => {
      // Arrange
      mockRuleApi(patternRule);

      // Act
      renderApp(RULE_PATH);

      // Assert
      expect(await screen.findByText(patternRule.arn)).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: 'order-created' })).toBeInTheDocument();
      expect(screen.getByText('New orders')).toBeInTheDocument();
      expect(screen.getByText('Enabled')).toBeInTheDocument();
      expect(screen.getByText('Standard')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'orders' })).toBeInTheDocument();
    });

    it('should show the event pattern pretty-printed on the first tab', async () => {
      // Arrange
      mockRuleApi(patternRule);

      // Act
      renderApp(RULE_PATH);

      // Assert
      const labelledElements = await screen.findAllByLabelText('Event pattern');
      const patternBlock = labelledElements.find((element) => element.tagName === 'PRE');
      expect(patternBlock?.textContent).toBe(
        JSON.stringify({ source: ['my.application'], 'detail-type': ['OrderCreated'] }, null, 2),
      );
      expect(screen.queryByRole('tab', { name: 'Schedule' })).not.toBeInTheDocument();
    });

    it('should show the schedule expression for a schedule rule', async () => {
      // Arrange
      const scheduleRule = createRuleDetail({
        name: 'order-created',
        eventBusName: 'orders',
        type: 'Scheduled',
        scheduleExpression: 'rate(5 minutes)',
        eventPattern: null,
      });
      mockRuleApi(scheduleRule);

      // Act
      renderApp(RULE_PATH);

      // Assert
      expect(await screen.findByRole('tab', { name: 'Schedule' })).toBeInTheDocument();
      expect(screen.getByText('rate(5 minutes)')).toBeInTheDocument();
      expect(screen.getByText('Scheduled Standard')).toBeInTheDocument();
      expect(screen.queryByRole('tab', { name: 'Event pattern' })).not.toBeInTheDocument();
    });

    it('should list the targets with their resource names, inputs and roles', async () => {
      // Arrange
      const user = userEvent.setup();
      mockRuleApi(patternRule);
      renderApp(RULE_PATH);

      // Act
      await user.click(await screen.findByRole('tab', { name: 'Targets' }));

      // Assert
      const fifoRow = (await screen.findByText('orders.fifo')).closest('tr');
      if (!fifoRow) throw new Error('No row for the FIFO target');
      expect(within(fifoRow).getByText('SQS queue')).toBeInTheDocument();
      expect(within(fifoRow).getByText('Input transformer')).toBeInTheDocument();
      expect(within(fifoRow).getByRole('link', { name: 'invoke' })).toHaveAttribute(
        'href',
        '/iam/roles/invoke',
      );
      const lambdaRow = screen.getByText('process-order').closest('tr');
      if (!lambdaRow) throw new Error('No row for the Lambda target');
      expect(within(lambdaRow).getByText('Lambda function')).toBeInTheDocument();
      expect(within(lambdaRow).getByText('-')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /Targets/ })).toHaveTextContent('(3)');
    });

    it('should show the additional settings of a target', async () => {
      // Arrange
      const user = userEvent.setup();
      mockRuleApi(patternRule);
      renderApp(RULE_PATH);
      await user.click(await screen.findByRole('tab', { name: 'Targets' }));

      // Act
      await user.click(
        await screen.findByRole('button', { name: 'Additional settings of Target2' }),
      );

      // Assert
      expect(screen.getByText('checkout')).toBeVisible();
      expect(screen.getByText('"<id>"')).toBeVisible();
      expect(screen.getByRole('link', { name: 'orders-dlq' })).toHaveAttribute(
        'href',
        '/sqs/queues/orders-dlq',
      );
    });

    it('should save the edited tags from the manage tags dialog', async () => {
      // Arrange
      const user = userEvent.setup();
      const tagsPath = `${RULE_API_PATH}/tags`;
      const fetchMock = mockRuleApi(patternRule, { [`PUT ${tagsPath}`]: { status: 204 } });
      renderApp(RULE_PATH);
      await user.click(await screen.findByRole('tab', { name: 'Tags' }));
      expect(await screen.findByText('team')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Manage tags' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Manage tags' }));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Add new tag' }));
      const keyInputs = dialog.getAllByPlaceholderText('Enter key');
      const valueInputs = dialog.getAllByPlaceholderText('Enter value');
      await user.type(keyInputs[1] as HTMLElement, 'env');
      await user.type(valueInputs[1] as HTMLElement, 'dev');
      await user.click(dialog.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(
        await screen.findByText('Tags for rule order-created were saved.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', tagsPath)).toEqual([
        { tags: { team: 'checkout', env: 'dev' }, loaded: { team: 'checkout' } },
      ]);
    });

    it('should disable an enabled rule from the header action', async () => {
      // Arrange
      const user = userEvent.setup();
      const disablePath = `${RULE_API_PATH}/disable`;
      const fetchMock = mockRuleApi(patternRule, { [`POST ${disablePath}`]: { status: 204 } });
      renderApp(RULE_PATH);
      await screen.findByText(patternRule.arn);

      // Act
      await user.click(screen.getByRole('button', { name: 'Disable' }));

      // Assert
      expect(await screen.findByText('Rule order-created was disabled.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', disablePath)).toHaveLength(1);
    });

    it('should delete the rule and return to the rules of its bus', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockRuleApi(patternRule, { [`DELETE ${RULE_API_PATH}`]: { status: 204 } });
      renderApp(RULE_PATH);
      await screen.findByText(patternRule.arn);
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Delete rule' }));

      // Act
      await user.type(dialog.getByPlaceholderText('delete'), 'delete');
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Rule order-created was deleted.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', RULE_API_PATH)).toHaveLength(1);
      await waitFor(() => expect(document.title).toMatch(/^Rules \|/));
      expect(await screen.findByText('No rules')).toBeInTheDocument();
    });
  });

  describe('when the rule does not exist', () => {
    it('should show the not found state with a link back to the rules', async () => {
      // Arrange
      mockApi({
        [RULE_API_PATH]: {
          status: 404,
          body: errorBody('ResourceNotFoundException', 'Rule order-created does not exist.'),
        },
      });

      // Act
      renderApp(RULE_PATH);

      // Assert
      expect(await screen.findByText('Rule not found')).toBeInTheDocument();
      const message = screen.getByText(/Rule order-created doesn't exist on event bus orders\./);
      expect(within(message).getByRole('link', { name: 'Rules' })).toHaveAttribute(
        'href',
        '/eventbridge/rules?bus=orders',
      );
    });
  });

  describe('when the rule fails to load', () => {
    it('should show the error with a retry button', async () => {
      // Arrange
      mockApi({
        [RULE_API_PATH]: { status: 500, body: errorBody('InternalError', 'Something broke.') },
      });

      // Act
      renderApp(RULE_PATH);

      // Assert
      expect(await screen.findByText('Failed to load rule')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    });
  });
});
