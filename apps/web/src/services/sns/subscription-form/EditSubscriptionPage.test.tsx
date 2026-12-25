import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createSubscriptionDetail, subscriptionApiUrl } from '../sns-test-data';

const subscription = createSubscriptionDetail({
  filterPolicy: '{"kind":["match"]}',
  filterPolicyScope: 'MessageAttributes',
});
const subscriptionArn = subscription.arn ?? '';
const EDIT_PATH = `/sns/subscriptions/${encodeURIComponent(subscriptionArn)}/edit`;
const SUBSCRIPTION_API_PATH = subscriptionApiUrl(subscriptionArn);

describe('EditSubscriptionPage', () => {
  it('should show the topic, protocol and endpoint as read-only details', async () => {
    // Arrange
    mockApi({
      [SUBSCRIPTION_API_PATH]: { body: { subscription } },
      '/api/sqs/queues': { body: { queues: [] } },
    });

    // Act
    renderApp(EDIT_PATH);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Edit subscription' }),
    ).toBeVisible();
    expect(screen.getByText(subscription.topicArn)).toBeInTheDocument();
    expect(screen.getByText('Amazon SQS')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Topic ARN' })).toBeNull();
    expect(screen.getByLabelText('Subscription filter policy JSON')).toHaveValue(
      JSON.stringify({ kind: ['match'] }, null, 2),
    );
  });

  it('should send only the attribute that changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`GET ${SUBSCRIPTION_API_PATH}`]: { body: { subscription } },
      [`PATCH ${SUBSCRIPTION_API_PATH}`]: { status: 204 },
      '/api/sqs/queues': { body: { queues: [] } },
    });
    renderApp(EDIT_PATH);

    // Act
    await user.click(await screen.findByRole('checkbox', { name: 'Enable raw message delivery' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(`Subscription ${subscription.id} updated successfully.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', SUBSCRIPTION_API_PATH)).toEqual([
      {
        attributes: { RawMessageDelivery: 'true' },
        loaded: { filterPolicy: subscription.filterPolicy },
      },
    ]);
  });

  it('should keep the typed filter policy when it changed elsewhere, and save it the second time', async () => {
    // Arrange
    const user = userEvent.setup();
    const changed = {
      ...subscription,
      filterPolicy: '{"kind":["from-the-cli"]}',
      rawMessageDelivery: true,
    };
    const fetchMock = mockApi({
      ...changedElsewhere({
        read: `GET ${SUBSCRIPTION_API_PATH}`,
        save: `PATCH ${SUBSCRIPTION_API_PATH}`,
        before: { subscription },
        after: { subscription: changed },
      }),
      '/api/sqs/queues': { body: { queues: [] } },
    });
    renderApp(EDIT_PATH);
    const editor = await screen.findByLabelText('Subscription filter policy JSON');
    fireEvent.change(editor, { target: { value: '{"kind":["typed"]}' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('The filter policy changed since you opened this page'),
    ).toBeVisible();
    expect(editor).toHaveValue('{"kind":["typed"]}');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert: the raw delivery that was turned on elsewhere stays on
    await screen.findByText(`Subscription ${subscription.id} updated successfully.`);
    const attributes = { FilterPolicy: '{"kind":["typed"]}' };
    expect(getRequestBodies(fetchMock, 'PATCH', SUBSCRIPTION_API_PATH)).toEqual([
      { attributes, loaded: { filterPolicy: subscription.filterPolicy } },
      { attributes, loaded: { filterPolicy: changed.filterPolicy } },
    ]);
  });

  it('should show the not found state when the subscription does not exist', async () => {
    // Arrange
    mockApi({
      [SUBSCRIPTION_API_PATH]: {
        status: 404,
        body: errorBody('NotFoundException', 'Subscription does not exist'),
      },
    });

    // Act
    renderApp(EDIT_PATH);

    // Assert
    expect(await screen.findByText('Subscription not found')).toBeInTheDocument();
  });
});
