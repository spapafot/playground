import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { openSelect } from '../groups/groups-test-data';
import { API, createSubscription, SOURCE_TYPES, TOPIC } from './operations-test-data';

const SUBSCRIPTION = 'lc-rds-operations-sub';

const formRoutes = {
  [API.snsTopics]: { body: { topics: [TOPIC] } },
  [API.sourceTypes]: { body: { sourceTypes: SOURCE_TYPES } },
  [API.sources('db-instance')]: { body: { sources: ['lc-db-one', 'lc-db-two'] } },
  [API.sources('db-cluster')]: { body: { sources: ['lc-cluster'] } },
};

describe('Event subscriptions', () => {
  describe('list', () => {
    it('should list the subscriptions with the captured columns and buttons', async () => {
      // Arrange
      mockApi({
        [API.subscriptions]: {
          body: { subscriptions: [createSubscription(SUBSCRIPTION, { enabled: false })] },
        },
      });

      // Act
      renderApp('/rds/event-subscriptions');

      // Assert
      const row = await screen.findByRole('row', { name: new RegExp(SUBSCRIPTION) });
      expect(within(row).getByText('Active')).toBeInTheDocument();
      expect(within(row).getByText('Instances')).toBeInTheDocument();
      expect(within(row).getByText('No')).toBeInTheDocument();
      for (const header of ['Name', 'Status', 'Source Type', 'Enabled']) {
        expect(screen.getByRole('columnheader', { name: new RegExp(header) })).toBeInTheDocument();
      }
      expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Create event subscription' })).toBeEnabled();
    });

    it('should show the console empty state', async () => {
      mockApi({ [API.subscriptions]: { body: { subscriptions: [] } } });

      renderApp('/rds/event-subscriptions');

      expect(await screen.findByText('No event subscription found')).toBeInTheDocument();
    });

    it('should delete the selected subscription after confirming', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [API.subscriptions]: { body: { subscriptions: [createSubscription(SUBSCRIPTION)] } },
        [`DELETE ${API.subscriptions}/${SUBSCRIPTION}`]: { status: 204 },
      });
      renderApp('/rds/event-subscriptions');
      await user.click(await screen.findByRole('checkbox', { name: `Select ${SUBSCRIPTION}` }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = screen.getByRole('dialog', { name: 'Delete event subscription?' });
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(
        await screen.findByText(`Successfully deleted event subscription ${SUBSCRIPTION}.`),
      ).toBeInTheDocument();
      expect(
        getRequestBodies(fetchMock, 'DELETE', `${API.subscriptions}/${SUBSCRIPTION}`),
      ).toHaveLength(1);
    });
  });

  describe('create', () => {
    it('should send the chosen topic, sources and categories', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...formRoutes,
        [`POST ${API.subscriptions}`]: {
          status: 201,
          body: { subscription: createSubscription(SUBSCRIPTION) },
        },
        [API.subscriptions]: { body: { subscriptions: [] } },
      });
      renderApp('/rds/event-subscriptions/create');
      await user.type(await screen.findByRole('textbox', { name: 'Name' }), SUBSCRIPTION);

      // Act
      await user.click(
        (await openSelect(user, /^ARN/)).getByRole('option', { name: new RegExp(TOPIC.name) }),
      );
      await user.click(
        (await openSelect(user, /^Source type/)).getByRole('option', { name: 'Instances' }),
      );
      await user.click(screen.getByRole('radio', { name: 'Select specific instances' }));
      const sources = await openSelect(user, /^Specific instances/);
      await user.click(sources.getByRole('option', { name: 'lc-db-two' }));
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('radio', { name: 'Select specific event categories' }));
      const categories = await openSelect(user, /^Specific event categories/);
      await user.click(categories.getByRole('option', { name: 'availability' }));
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('checkbox', { name: /Enable subscription/ }));
      await user.click(screen.getByRole('button', { name: 'Create' }));

      // Assert
      expect(
        await screen.findByText(`Successfully created event subscription ${SUBSCRIPTION}.`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', API.subscriptions)).toEqual([
        {
          name: SUBSCRIPTION,
          snsTopicArn: TOPIC.arn,
          sourceType: 'db-instance',
          sourceIds: ['lc-db-two'],
          eventCategories: ['availability'],
          enabled: false,
        },
      ]);
    });

    it('should name every missing field instead of submitting', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi(formRoutes);
      renderApp('/rds/event-subscriptions/create');

      await user.click(await screen.findByRole('button', { name: 'Create' }));

      expect(await screen.findByText('Enter a name.')).toBeInTheDocument();
      expect(screen.getByText('Choose an SNS topic.')).toBeInTheDocument();
      expect(screen.getByText('Choose a source type.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', API.subscriptions)).toHaveLength(0);
    });

    it('should show the emulator error and stay on the form', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        ...formRoutes,
        [`POST ${API.subscriptions}`]: {
          status: 409,
          body: errorBody('SubscriptionAlreadyExistFault', 'Subscription already exists'),
        },
      });
      renderApp('/rds/event-subscriptions/create');
      await user.type(await screen.findByRole('textbox', { name: 'Name' }), SUBSCRIPTION);
      await user.click(
        (await openSelect(user, /^ARN/)).getByRole('option', { name: new RegExp(TOPIC.name) }),
      );
      await user.click(
        (await openSelect(user, /^Source type/)).getByRole('option', { name: 'Clusters' }),
      );

      // Act
      await user.click(screen.getByRole('button', { name: 'Create' }));

      // Assert
      expect(await screen.findByText('Subscription already exists')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Create event subscription' })).toBeVisible();
    });
  });

  describe('edit', () => {
    it('should keep the name and send only what changed', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...formRoutes,
        [`${API.subscriptions}/${SUBSCRIPTION}`]: {
          body: {
            subscription: createSubscription(SUBSCRIPTION, {
              sourceIds: ['lc-db-one'],
              eventCategories: ['backup'],
            }),
          },
        },
        [`PATCH ${API.subscriptions}/${SUBSCRIPTION}`]: {
          body: { subscription: createSubscription(SUBSCRIPTION) },
        },
        [API.subscriptions]: { body: { subscriptions: [] } },
      });
      renderApp(`/rds/event-subscriptions/${SUBSCRIPTION}/edit`);
      const name = await screen.findByRole('textbox', { name: 'Name' });
      expect(name).toHaveValue(SUBSCRIPTION);
      expect(name).toHaveAttribute('readonly');

      // Act
      await user.click(await screen.findByRole('radio', { name: 'All event categories' }));
      await user.click(screen.getByRole('button', { name: 'Edit' }));

      // Assert
      await waitFor(() =>
        expect(
          getRequestBodies(fetchMock, 'PATCH', `${API.subscriptions}/${SUBSCRIPTION}`),
        ).toEqual([
          {
            eventCategories: [],
            loaded: {
              sourceType: 'db-instance',
              sourceIds: ['lc-db-one'],
              eventCategories: ['backup'],
            },
          },
        ]),
      );
      expect(
        await screen.findByText(`Successfully modified event subscription ${SUBSCRIPTION}.`),
      ).toBeInTheDocument();
    });

    it('should show what changed elsewhere and save the choice again after a 409', async () => {
      // Arrange: the topic and the categories change while the page is open
      const user = userEvent.setup();
      const path = `${API.subscriptions}/${SUBSCRIPTION}`;
      const newTopic = `${TOPIC.arn}-new`;
      const fetchMock = mockApi({
        ...formRoutes,
        [API.subscriptions]: { body: { subscriptions: [] } },
        ...changedElsewhere({
          read: `GET ${path}`,
          save: `PATCH ${path}`,
          before: {
            subscription: createSubscription(SUBSCRIPTION, { eventCategories: ['backup'] }),
          },
          after: {
            subscription: createSubscription(SUBSCRIPTION, {
              snsTopicArn: newTopic,
              eventCategories: ['backup', 'failover'],
            }),
          },
          saved: { body: { subscription: createSubscription(SUBSCRIPTION) } },
        }),
      });
      renderApp(`/rds/event-subscriptions/${SUBSCRIPTION}/edit`);
      await user.click(await screen.findByRole('radio', { name: 'All event categories' }));

      // Act: the first save is refused
      await user.click(screen.getByRole('button', { name: 'Edit' }));

      // Assert
      expect(await screen.findByText('Event categories: backup, failover')).toBeInTheDocument();
      expect(screen.queryByText(/^SNS topic: /)).not.toBeInTheDocument();
      expect(screen.getByRole('radio', { name: 'All event categories' })).toBeChecked();
      expect(screen.getByRole('button', { name: new RegExp(newTopic) })).toBeInTheDocument();

      // Act: the second save goes through
      await user.click(screen.getByRole('button', { name: 'Edit' }));

      // Assert
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'PATCH', path)[1]).toEqual({
          eventCategories: [],
          loaded: {
            sourceType: 'db-instance',
            sourceIds: [],
            eventCategories: ['backup', 'failover'],
          },
        }),
      );
      expect(
        await screen.findByText(`Successfully modified event subscription ${SUBSCRIPTION}.`),
      ).toBeInTheDocument();
    });

    it('should save the source type of a subscription that had none', async () => {
      // Arrange
      const user = userEvent.setup();
      const path = `${API.subscriptions}/${SUBSCRIPTION}`;
      const fetchMock = mockApi({
        ...formRoutes,
        [API.subscriptions]: { body: { subscriptions: [] } },
        [path]: { body: { subscription: createSubscription(SUBSCRIPTION, { sourceType: null }) } },
        [`PATCH ${path}`]: { body: { subscription: createSubscription(SUBSCRIPTION) } },
      });
      renderApp(`/rds/event-subscriptions/${SUBSCRIPTION}/edit`);
      await screen.findByRole('textbox', { name: 'Name' });

      // Act
      await user.click(
        (await openSelect(user, /^Source type/)).getByRole('option', { name: 'Instances' }),
      );
      await user.click(screen.getByRole('button', { name: 'Edit' }));

      // Assert
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'PATCH', path)).toEqual([
          {
            sourceType: 'db-instance',
            sourceIds: [],
            eventCategories: [],
            loaded: { sourceType: null, sourceIds: [], eventCategories: [] },
          },
        ]),
      );
    });

    it('should say that the choice is gone when the source type changed elsewhere', async () => {
      // Arrange
      const user = userEvent.setup();
      const path = `${API.subscriptions}/${SUBSCRIPTION}`;
      mockApi({
        ...formRoutes,
        ...changedElsewhere({
          read: `GET ${path}`,
          save: `PATCH ${path}`,
          before: {
            subscription: createSubscription(SUBSCRIPTION, { eventCategories: ['backup'] }),
          },
          after: { subscription: createSubscription(SUBSCRIPTION, { sourceType: 'db-cluster' }) },
          saved: { body: { subscription: createSubscription(SUBSCRIPTION) } },
        }),
      });
      renderApp(`/rds/event-subscriptions/${SUBSCRIPTION}/edit`);
      await user.click(await screen.findByRole('radio', { name: 'All event categories' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Edit' }));

      // Assert
      expect(
        await screen.findByText(/Only the sources and event categories that you chose are gone/),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Source type/ })).toHaveTextContent('Clusters');
    });

    it('should say when the subscription does not exist', async () => {
      mockApi({
        ...formRoutes,
        [`${API.subscriptions}/lc-nope`]: {
          status: 404,
          body: errorBody('SubscriptionNotFoundFault', 'Event Subscription lc-nope not found.'),
        },
      });

      renderApp('/rds/event-subscriptions/lc-nope/edit');

      expect(await screen.findByText('Event subscription not found')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Go to Event subscriptions' })).toBeInTheDocument();
    });
  });
});
