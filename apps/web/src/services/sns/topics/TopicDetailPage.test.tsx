import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { createTopicDetail, topicApiUrl } from '../sns-test-data';
import type { TopicDetail } from '../sns-types';

const TOPICS_API_PATH = '/api/sns/topics';

function topicPagePath(topic: TopicDetail): string {
  return `/sns/topics/${encodeURIComponent(topic.arn)}`;
}

function mockTopicApi(topic: TopicDetail, extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [`GET ${topicApiUrl(topic.arn)}`]: { body: { topic } },
    [`${topicApiUrl(topic.arn)}/subscriptions`]: { body: { subscriptions: [] } },
    ...extraRoutes,
  });
}

describe('TopicDetailPage', () => {
  describe('when the topic exists', () => {
    it('should show the details of the topic', async () => {
      // Arrange
      const topic = createTopicDetail({ displayName: 'Orders', maximumMessageSize: 1048576 });
      mockTopicApi(topic);

      // Act
      renderApp(topicPagePath(topic));

      // Assert
      expect(await screen.findByText('1024 KiB')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: 'orders' })).toBeInTheDocument();
      expect(screen.getByText(topic.arn)).toBeInTheDocument();
      expect(screen.getByText('Orders')).toBeInTheDocument();
      expect(screen.getByText('Standard')).toBeInTheDocument();
      expect(within(screen.getByRole('main')).getByText('000000000000')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Copy ARN' })).toBeInTheDocument();
    });

    it('should show the pretty-printed access policy on the Access policy tab', async () => {
      // Arrange
      const user = userEvent.setup();
      const topic = createTopicDetail();
      mockTopicApi(topic);
      renderApp(topicPagePath(topic));

      // Act
      await user.click(await screen.findByRole('tab', { name: 'Access policy' }));

      // Assert
      const policy = await screen.findByLabelText('Access policy', { selector: 'pre' });
      expect(policy.textContent).toContain('  "Version": "2008-10-17",');
    });

    it('should show the KMS key on the Encryption tab when encryption is on', async () => {
      // Arrange
      const user = userEvent.setup();
      const topic = createTopicDetail({ kmsMasterKeyId: 'alias/aws/sns' });
      mockTopicApi(topic);
      renderApp(topicPagePath(topic));

      // Act
      await user.click(await screen.findByRole('tab', { name: 'Encryption' }));

      // Assert
      expect(await screen.findByText('Enabled')).toBeInTheDocument();
      expect(screen.getByText('alias/aws/sns')).toBeInTheDocument();
    });

    it('should show the default delivery policy values on the Delivery policy tab', async () => {
      // Arrange
      const user = userEvent.setup();
      const topic = createTopicDetail();
      mockTopicApi(topic);
      renderApp(topicPagePath(topic));

      // Act
      await user.click(await screen.findByRole('tab', { name: 'Delivery policy (HTTP/S)' }));

      // Assert
      expect(await screen.findByText('Linear')).toBeInTheDocument();
      expect(screen.getAllByText('20 seconds')).toHaveLength(2);
      expect(screen.getByText('text/plain; charset=UTF-8')).toBeInTheDocument();
      expect(screen.getByText('False')).toBeInTheDocument();
    });

    it('should not offer the delivery policy tab on a FIFO topic', async () => {
      // Arrange
      const topic = createTopicDetail({ name: 'payments.fifo', type: 'FIFO' });
      mockTopicApi(topic);

      // Act
      renderApp(topicPagePath(topic));

      // Assert
      expect(await screen.findByRole('tab', { name: 'Encryption' })).toBeInTheDocument();
      expect(screen.queryByRole('tab', { name: 'Delivery policy (HTTP/S)' })).toBeNull();
      expect(screen.getByText('Content-based message deduplication')).toBeInTheDocument();
    });

    it('should save the managed tags with those that the dialog was opened with', async () => {
      // Arrange
      const user = userEvent.setup();
      const topic = createTopicDetail({ tags: { team: 'checkout' } });
      const fetchMock = mockTopicApi(topic, {
        [`PUT ${topicApiUrl(topic.arn)}/tags`]: { status: 204 },
      });
      renderApp(topicPagePath(topic));
      await user.click(await screen.findByRole('tab', { name: 'Tags' }));
      await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
      const dialog = within(await screen.findByRole('dialog'));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Add new tag' }));
      const newKeyInput = dialog.getAllByPlaceholderText('Enter key').at(-1);
      if (!newKeyInput) {
        throw new Error('No key input for the new tag');
      }
      await user.type(newKeyInput, 'env');
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText('Tags for topic orders updated successfully.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', `${topicApiUrl(topic.arn)}/tags`)).toEqual([
        { tags: { team: 'checkout', env: '' }, loaded: topic.tags },
      ]);
    });

    it('should show why the tags were refused in the dialog', async () => {
      // Arrange
      const user = userEvent.setup();
      const topic = createTopicDetail({ tags: { team: 'checkout' } });
      mockTopicApi(topic, {
        [`PUT ${topicApiUrl(topic.arn)}/tags`]: {
          status: 400,
          body: errorBody('InvalidParameterException', 'Too many tags'),
        },
      });
      renderApp(topicPagePath(topic));
      await user.click(await screen.findByRole('tab', { name: 'Tags' }));
      await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
      const dialog = within(await screen.findByRole('dialog'));

      // Act
      await user.type(dialog.getByDisplayValue('checkout'), '-2');
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      await expectErrorInDialog('Manage tags', {
        header: 'Failed to update tags',
        message: 'Too many tags',
      });
    });
  });

  describe('when the topic does not exist', () => {
    it('should show the not found state', async () => {
      // Arrange
      const topic = createTopicDetail({ name: 'missing' });
      mockApi({
        [topicApiUrl(topic.arn)]: {
          status: 404,
          body: errorBody('NotFoundException', 'Topic does not exist'),
        },
      });

      // Act
      renderApp(topicPagePath(topic));

      // Assert
      expect(await screen.findByText('Topic not found')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Go to Topics' })).toBeInTheDocument();
    });
  });

  describe('delete topic', () => {
    it('should go to the Topics list after the topic is deleted', async () => {
      // Arrange
      const user = userEvent.setup();
      const topic = createTopicDetail();
      const fetchMock = mockTopicApi(topic, {
        [`DELETE ${topicApiUrl(topic.arn)}`]: { status: 204 },
        [TOPICS_API_PATH]: { body: { topics: [] } },
      });
      renderApp(topicPagePath(topic));
      await screen.findByText(topic.arn);
      // The page header comes before the Subscriptions tab, which has a Delete button too.
      const [headerDeleteButton] = screen.getAllByRole('button', { name: 'Delete' });
      if (!headerDeleteButton) {
        throw new Error('No Delete button in the page header');
      }
      await user.click(headerDeleteButton);
      const dialog = within(await screen.findByRole('dialog'));

      // Act
      await user.type(dialog.getByPlaceholderText('delete me'), 'delete me');
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('No topics')).toBeInTheDocument();
      expect(screen.getByText('Topic orders deleted successfully.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', topicApiUrl(topic.arn))).toHaveLength(1);
    });
  });
});
