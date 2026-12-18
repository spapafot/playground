import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createTopicSummary, topicApiUrl } from '../sns-test-data';

const TOPICS_PATH = '/sns/topics';
const TOPICS_API_PATH = '/api/sns/topics';

const ordersTopic = createTopicSummary('orders');
const paymentsTopic = createTopicSummary('payments.fifo');

function getRowOf(topicName: string): HTMLElement {
  const row = screen.getByRole('link', { name: topicName }).closest('tr');
  if (!row) {
    throw new Error(`No table row for ${topicName}`);
  }
  return row;
}

describe('TopicListPage', () => {
  describe('when the emulator has topics', () => {
    it('should render a row for each topic with its type and ARN', async () => {
      // Arrange
      mockApi({ [TOPICS_API_PATH]: { body: { topics: [ordersTopic, paymentsTopic] } } });

      // Act
      renderApp(TOPICS_PATH);

      // Assert
      expect(await screen.findByRole('link', { name: 'orders' })).toHaveAttribute(
        'href',
        `/sns/topics/${encodeURIComponent(ordersTopic.arn)}`,
      );
      const ordersRow = within(getRowOf('orders'));
      expect(ordersRow.getByText('Standard')).toBeInTheDocument();
      expect(ordersRow.getByText(ordersTopic.arn)).toBeInTheDocument();
      expect(within(getRowOf('payments.fifo')).getByText('FIFO')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: /Topics/ })).toHaveTextContent('(2)');
    });

    it('should enable the row actions only when a topic is selected', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [TOPICS_API_PATH]: { body: { topics: [ordersTopic] } } });
      renderApp(TOPICS_PATH);
      await screen.findByRole('link', { name: 'orders' });
      const actionNames = ['Edit', 'Delete', 'Publish message'];
      for (const name of actionNames) {
        expect(screen.getByRole('button', { name })).toBeDisabled();
      }

      // Act
      await user.click(screen.getByRole('radio', { name: 'Select orders' }));

      // Assert
      for (const name of actionNames) {
        expect(screen.getByRole('button', { name })).toBeEnabled();
      }
    });
  });

  describe('when there are no topics', () => {
    it('should show the empty state with a create button', async () => {
      // Arrange
      mockApi({ [TOPICS_API_PATH]: { body: { topics: [] } } });

      // Act
      renderApp(TOPICS_PATH);

      // Assert
      expect(await screen.findByText('No topics')).toBeInTheDocument();
      expect(screen.getByText('To get started, create a topic.')).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: 'Create topic' })).toHaveLength(2);
    });
  });

  describe('when the topics cannot be loaded', () => {
    it('should show the error and load again on Retry', async () => {
      // Arrange
      const user = userEvent.setup();
      let callCount = 0;
      mockApi({
        [TOPICS_API_PATH]: () => {
          callCount += 1;
          return callCount === 1
            ? { status: 500, body: errorBody('InternalError', 'Topic listing failed.') }
            : { body: { topics: [ordersTopic] } };
        },
      });
      renderApp(TOPICS_PATH);
      expect(await screen.findByText('Topic listing failed.')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Retry' }));

      // Assert
      expect(await screen.findByRole('link', { name: 'orders' })).toBeInTheDocument();
    });
  });

  describe('delete topic', () => {
    it('should delete the topic only after "delete me" is typed', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      const fetchMock = mockApi({
        // The refreshed list has no row any more, and the dialog must still report the success
        [TOPICS_API_PATH]: () => ({ body: { topics: isDeleted ? [] : [ordersTopic] } }),
        [`DELETE ${topicApiUrl(ordersTopic.arn)}`]: () => {
          isDeleted = true;
          return { status: 204 };
        },
      });
      renderApp(TOPICS_PATH);
      await user.click(await screen.findByRole('radio', { name: 'Select orders' }));
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = within(await screen.findByRole('dialog'));
      const confirmButton = dialog.getByRole('button', { name: 'Delete' });
      expect(confirmButton).toBeDisabled();

      // Act
      await user.type(dialog.getByPlaceholderText('delete me'), 'delete me');
      await user.click(confirmButton);

      // Assert
      expect(await screen.findByText('Topic orders deleted successfully.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', topicApiUrl(ordersTopic.arn))).toHaveLength(1);
    });
  });
});
