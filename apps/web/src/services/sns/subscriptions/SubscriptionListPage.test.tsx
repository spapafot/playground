import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { NotificationsProvider } from '../../../shell/notifications';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createPendingSubscription,
  createSubscriptionSummary,
  subscriptionApiUrl,
  topicApiUrl,
  topicArnFor,
} from '../sns-test-data';
import { SubscriptionsTable } from './SubscriptionsTable';

const SUBSCRIPTIONS_PATH = '/sns/subscriptions';
const SUBSCRIPTIONS_API_PATH = '/api/sns/subscriptions';

const sqsSubscription = createSubscriptionSummary({ id: 'aaaa1111-sqs' });
const lambdaSubscription = createSubscriptionSummary({
  id: 'bbbb2222-lambda',
  protocol: 'lambda',
  endpoint: 'arn:aws:lambda:us-east-1:000000000000:function:handler',
});
const pendingSubscription = createPendingSubscription();

function getRowOf(text: string): HTMLElement {
  const row = screen.getByText(text).closest('tr');
  if (!row) {
    throw new Error(`No table row for ${text}`);
  }
  return row;
}

async function selectRow(user: ReturnType<typeof userEvent.setup>, label: string): Promise<void> {
  await user.click(await screen.findByRole('checkbox', { name: `Select ${label}` }));
}

describe('SubscriptionListPage', () => {
  describe('when the emulator has subscriptions', () => {
    it('should render each subscription with its endpoint, status, protocol and topic', async () => {
      // Arrange
      mockApi({
        [SUBSCRIPTIONS_API_PATH]: {
          body: { subscriptions: [sqsSubscription, pendingSubscription] },
        },
      });

      // Act
      renderApp(SUBSCRIPTIONS_PATH);

      // Assert
      const idLink = await screen.findByRole('link', { name: 'aaaa1111-sqs' });
      const sqsRow = within(getRowOf(sqsSubscription.endpoint));
      expect(sqsRow.getByText('Confirmed')).toBeInTheDocument();
      expect(sqsRow.getByText('SQS')).toBeInTheDocument();
      expect(sqsRow.getByRole('link', { name: 'orders' })).toBeInTheDocument();
      expect(idLink).toHaveAttribute(
        'href',
        `/sns/subscriptions/${encodeURIComponent(sqsSubscription.arn ?? '')}`,
      );
    });

    it('should show a pending subscription without a link to a details page', async () => {
      // Arrange
      mockApi({
        [SUBSCRIPTIONS_API_PATH]: {
          body: { subscriptions: [sqsSubscription, pendingSubscription] },
        },
      });

      // Act
      renderApp(SUBSCRIPTIONS_PATH);

      // Assert
      await screen.findByRole('link', { name: 'aaaa1111-sqs' });
      const pendingRow = within(getRowOf('test@example.com'));
      expect(pendingRow.getAllByText('Pending confirmation')).toHaveLength(2);
      expect(pendingRow.getByText('EMAIL')).toBeInTheDocument();
      expect(pendingRow.queryByRole('link', { name: 'Pending confirmation' })).toBeNull();
    });
  });

  describe('when there are no subscriptions', () => {
    it('should show the empty state with a create button', async () => {
      // Arrange
      mockApi({ [SUBSCRIPTIONS_API_PATH]: { body: { subscriptions: [] } } });

      // Act
      renderApp(SUBSCRIPTIONS_PATH);

      // Assert
      expect(await screen.findByText('No subscriptions found.')).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: 'Create subscription' })).toHaveLength(2);
    });
  });

  describe('when loading fails', () => {
    it('should show the error and load again after Retry', async () => {
      // Arrange
      const user = userEvent.setup();
      let callCount = 0;
      mockApi({
        [SUBSCRIPTIONS_API_PATH]: () => {
          callCount += 1;
          return callCount === 1
            ? { status: 500, body: errorBody('InternalError', 'Emulator exploded') }
            : { body: { subscriptions: [sqsSubscription] } };
        },
      });
      renderApp(SUBSCRIPTIONS_PATH);
      expect(await screen.findByText('Emulator exploded')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Retry' }));

      // Assert
      expect(await screen.findByRole('link', { name: 'aaaa1111-sqs' })).toBeInTheDocument();
    });
  });

  describe('delete', () => {
    it('should delete every selected subscription and report the result', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [SUBSCRIPTIONS_API_PATH]: {
          body: { subscriptions: [sqsSubscription, lambdaSubscription] },
        },
        [`DELETE ${subscriptionApiUrl(sqsSubscription.arn ?? '')}`]: { status: 204 },
        [`DELETE ${subscriptionApiUrl(lambdaSubscription.arn ?? '')}`]: { status: 204 },
      });
      renderApp(SUBSCRIPTIONS_PATH);
      await selectRow(user, 'aaaa1111-sqs');
      await selectRow(user, 'bbbb2222-lambda');

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('2 subscriptions deleted successfully.')).toBeInTheDocument();
      expect(
        getRequestBodies(fetchMock, 'DELETE', subscriptionApiUrl(sqsSubscription.arn ?? '')),
      ).toHaveLength(1);
      expect(
        getRequestBodies(fetchMock, 'DELETE', subscriptionApiUrl(lambdaSubscription.arn ?? '')),
      ).toHaveLength(1);
    });

    it('should report a subscription the emulator refused to delete', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [SUBSCRIPTIONS_API_PATH]: { body: { subscriptions: [sqsSubscription] } },
        [`DELETE ${subscriptionApiUrl(sqsSubscription.arn ?? '')}`]: {
          status: 400,
          body: errorBody('InvalidParameterException', 'Invalid parameter: SubscriptionArn'),
        },
      });
      renderApp(SUBSCRIPTIONS_PATH);
      await selectRow(user, 'aaaa1111-sqs');

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(
        await screen.findByText('Failed to delete subscription aaaa1111-sqs'),
      ).toBeInTheDocument();
    });

    it('should keep Delete disabled while a pending subscription is selected', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [SUBSCRIPTIONS_API_PATH]: {
          body: { subscriptions: [sqsSubscription, pendingSubscription] },
        },
      });
      renderApp(SUBSCRIPTIONS_PATH);

      // Act
      await selectRow(user, 'test@example.com (pending confirmation)');

      // Assert
      // A disabled button with a reason stays focusable, so it is only aria-disabled.
      expect(screen.getByRole('button', { name: 'Delete' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
      expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Confirm subscription' })).toBeEnabled();
    });
  });
});

describe('confirmation of a pending subscription', () => {
  const confirmPath = `${topicApiUrl(pendingSubscription.topicArn)}/confirm-subscription`;

  function mockPending() {
    return mockApi({
      [`GET ${SUBSCRIPTIONS_API_PATH}`]: { body: { subscriptions: [pendingSubscription] } },
      [`POST ${SUBSCRIPTIONS_API_PATH}`]: { status: 201, body: { arn: 'arn' } },
      [`POST ${confirmPath}`]: { body: { arn: 'arn' } },
    });
  }

  it('should subscribe the endpoint again to request the confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPending();
    renderApp(SUBSCRIPTIONS_PATH);
    await selectRow(user, 'test@example.com (pending confirmation)');

    // Act
    await user.click(screen.getByRole('button', { name: 'Request confirmation' }));

    // Assert
    expect(
      await screen.findByText('Confirmation request sent to test@example.com.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', SUBSCRIPTIONS_API_PATH)).toEqual([
      {
        topicArn: pendingSubscription.topicArn,
        protocol: 'email',
        endpoint: 'test@example.com',
      },
    ]);
  });

  it('should confirm with the token of the pasted confirmation URL', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPending();
    renderApp(SUBSCRIPTIONS_PATH);
    await selectRow(user, 'test@example.com (pending confirmation)');
    await user.click(screen.getByRole('button', { name: 'Confirm subscription' }));
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Confirm subscription' }));
    expect(dialog.getByText('Enter a confirmation URL or token.')).toBeInTheDocument();
    await user.type(
      dialog.getByRole('textbox'),
      'https://127.0.0.1:9297/?Action=ConfirmSubscription&Token=abc123',
    );
    await user.click(dialog.getByRole('button', { name: 'Confirm subscription' }));

    // Assert
    expect(await screen.findByText('Subscription confirmed successfully.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', confirmPath)).toEqual([{ token: 'abc123' }]);
  });
});

describe('SubscriptionsTable on a topic page', () => {
  it('should list the topic subscriptions without a Topic column', async () => {
    // Arrange
    const topicArn = topicArnFor('orders');
    const fetchMock = mockApi({
      [`${topicApiUrl(topicArn)}/subscriptions`]: { body: { subscriptions: [sqsSubscription] } },
    });

    // Act
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <NotificationsProvider>
            <SubscriptionsTable topicArn={topicArn} />
          </NotificationsProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    // Assert
    expect(await screen.findByRole('link', { name: 'aaaa1111-sqs' })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /Topic/ })).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: /Subscriptions/ })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'GET', SUBSCRIPTIONS_API_PATH)).toHaveLength(0);
  });
});
