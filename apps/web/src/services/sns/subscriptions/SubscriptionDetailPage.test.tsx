import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createSubscriptionDetail, subscriptionApiUrl } from '../sns-test-data';

const subscription = createSubscriptionDetail({
  id: 'b3fcfefc-84e9-4ff8-a2a5-e5d22df41c35',
  rawMessageDelivery: true,
  filterPolicy: '{"kind":["match"]}',
  filterPolicyScope: 'MessageBody',
  redrivePolicy: '{"deadLetterTargetArn":"arn:aws:sqs:us-east-1:000000000000:orders-dlq"}',
});
const subscriptionArn = subscription.arn ?? '';
const SUBSCRIPTION_PATH = `/sns/subscriptions/${encodeURIComponent(subscriptionArn)}`;
const SUBSCRIPTION_API_PATH = subscriptionApiUrl(subscriptionArn);

describe('SubscriptionDetailPage', () => {
  describe('when the subscription exists', () => {
    it('should show the subscription ID and its details', async () => {
      // Arrange
      mockApi({ [SUBSCRIPTION_API_PATH]: { body: { subscription } } });

      // Act
      renderApp(SUBSCRIPTION_PATH);

      // Assert
      expect(await screen.findByText(subscriptionArn)).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { level: 1, name: 'b3fcfefc-84e9-4ff8-a2a5-e5d22df41c35' }),
      ).toBeInTheDocument();
      expect(screen.getByText(subscription.endpoint)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'orders' })).toBeInTheDocument();
      expect(screen.getByText('Confirmed')).toBeInTheDocument();
      expect(screen.getByText('SQS')).toBeInTheDocument();
      expect(screen.getByText('Enabled')).toBeInTheDocument();
    });

    it('should follow a running replay until its status changes', async () => {
      // Arrange
      let requestCount = 0;
      mockApi({
        [SUBSCRIPTION_API_PATH]: () => {
          requestCount += 1;
          const replayStatus = requestCount === 1 ? 'Pending' : 'Completed';
          const replayPolicy = '{"PointType":"Timestamp","StartingPoint":"2026-12-08T09:00:00Z"}';
          return { body: { subscription: { ...subscription, replayPolicy, replayStatus } } };
        },
      });

      // Act
      renderApp(SUBSCRIPTION_PATH);

      // Assert
      expect(await screen.findByText('Pending')).toBeInTheDocument();
      expect(await screen.findByText('Completed', {}, { timeout: 5000 })).toBeInTheDocument();
    });

    it('should show the filter policy with its scope on the first tab', async () => {
      // Arrange
      mockApi({ [SUBSCRIPTION_API_PATH]: { body: { subscription } } });

      // Act
      renderApp(SUBSCRIPTION_PATH);

      // Assert
      const policyBlock = await screen.findByLabelText('Subscription filter policy JSON');
      expect(policyBlock.textContent).toBe(JSON.stringify({ kind: ['match'] }, null, 2));
      expect(screen.getByText('Message body')).toBeInTheDocument();
    });

    it('should show the dead-letter queue on the redrive policy tab', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [SUBSCRIPTION_API_PATH]: { body: { subscription } } });
      renderApp(SUBSCRIPTION_PATH);
      await screen.findByText(subscriptionArn);

      // Act
      await user.click(screen.getByRole('tab', { name: 'Redrive policy (dead-letter queue)' }));

      // Assert
      expect(
        await screen.findByText('arn:aws:sqs:us-east-1:000000000000:orders-dlq'),
      ).toBeInTheDocument();
    });

    it('should show empty states when the subscription has no policies', async () => {
      // Arrange
      const plainSubscription = createSubscriptionDetail();
      const plainArn = plainSubscription.arn ?? '';
      mockApi({ [subscriptionApiUrl(plainArn)]: { body: { subscription: plainSubscription } } });

      // Act
      renderApp(`/sns/subscriptions/${encodeURIComponent(plainArn)}`);

      // Assert
      expect(await screen.findByText('No subscription filter policy')).toBeInTheDocument();
    });

    it('should delete the subscription and return to the subscriptions list', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [`GET ${SUBSCRIPTION_API_PATH}`]: { body: { subscription } },
        [`DELETE ${SUBSCRIPTION_API_PATH}`]: { status: 204 },
        '/api/sns/subscriptions': { body: { subscriptions: [] } },
      });
      renderApp(SUBSCRIPTION_PATH);
      await screen.findByText(subscriptionArn);

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(
        await screen.findByText(
          'Subscription b3fcfefc-84e9-4ff8-a2a5-e5d22df41c35 deleted successfully.',
        ),
      ).toBeInTheDocument();
      expect(await screen.findByText('No subscriptions found.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', SUBSCRIPTION_API_PATH)).toHaveLength(1);
    });
  });

  describe('when the subscription does not exist', () => {
    it('should show the not found state with a link back to the list', async () => {
      // Arrange
      mockApi({
        [SUBSCRIPTION_API_PATH]: {
          status: 404,
          body: errorBody('NotFoundException', 'Subscription does not exist'),
        },
      });

      // Act
      renderApp(SUBSCRIPTION_PATH);

      // Assert
      expect(await screen.findByText('Subscription not found')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Back to Subscriptions' })).toBeInTheDocument();
    });
  });
});
