import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import type { QueueDetail } from '../../../api/types';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createQueueDetail } from '../sqs-test-data';

const EDIT_PATH = '/sqs/queues/orders/edit';
const QUEUE_API_PATH = '/api/sqs/queues/orders';
const TAGS_API_PATH = `${QUEUE_API_PATH}/tags`;

const taggedQueue = createQueueDetail({ tags: { team: 'checkout' } });

function mockEditApi(queue: QueueDetail, tagsResponse = { status: 204 }) {
  return mockApi({
    '/api/sqs/queues': { body: { queues: [queue] } },
    [`GET ${QUEUE_API_PATH}`]: { body: { queue } },
    [`PATCH ${QUEUE_API_PATH}`]: { status: 204 },
    [`PUT ${TAGS_API_PATH}`]: tagsResponse,
  });
}

async function findSaveButton(): Promise<HTMLElement> {
  return screen.findByRole('button', { name: 'Save' });
}

describe('EditQueuePage', () => {
  it('should show the queue name read-only and prefill its settings and tags', async () => {
    // Arrange
    mockEditApi(taggedQueue);

    // Act
    renderApp(EDIT_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Edit orders' })).toBeVisible();
    expect(screen.queryByPlaceholderText('MyQueue')).not.toBeInTheDocument();
    expect(screen.getByRole('spinbutton', { name: /Visibility timeout/ })).toHaveValue(30);
    expect(screen.getByPlaceholderText('Enter key')).toHaveValue('team');
    expect(screen.getByPlaceholderText('Enter value')).toHaveValue('checkout');
  });

  it('should save changed attributes without touching unchanged tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditApi(taggedQueue);
    renderApp(EDIT_PATH);
    const saveButton = await findSaveButton();
    const visibilityInput = screen.getByRole('spinbutton', { name: /Visibility timeout/ });

    // Act
    await user.clear(visibilityInput);
    await user.type(visibilityInput, '45');
    await user.click(saveButton);

    // Assert
    expect(await screen.findByText('Queue orders updated successfully.')).toBeInTheDocument();
    const [patchBody] = getRequestBodies(fetchMock, 'PATCH', QUEUE_API_PATH) as [
      { attributes: Record<string, string> },
    ];
    expect(patchBody.attributes).toMatchObject({ VisibilityTimeout: '45' });
    expect(patchBody.attributes).not.toHaveProperty('FifoQueue');
    expect(getRequestBodies(fetchMock, 'PUT', TAGS_API_PATH)).toHaveLength(0);
  });

  it('should replace the tag set with the edited tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditApi(taggedQueue);
    renderApp(EDIT_PATH);
    const saveButton = await findSaveButton();

    // Act
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    const keyInputs = screen.getAllByPlaceholderText('Enter key');
    const valueInputs = screen.getAllByPlaceholderText('Enter value');
    await user.type(keyInputs[1] as HTMLElement, 'env');
    await user.type(valueInputs[1] as HTMLElement, 'dev');
    await user.click(saveButton);

    // Assert
    expect(await screen.findByText('Queue orders updated successfully.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', TAGS_API_PATH)).toEqual([
      { tags: { team: 'checkout', env: 'dev' } },
    ]);
  });

  it('should send an empty tag set when the last tag is removed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditApi(taggedQueue);
    renderApp(EDIT_PATH);
    const saveButton = await findSaveButton();

    // Act
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    await user.click(saveButton);

    // Assert
    expect(await screen.findByText('Queue orders updated successfully.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', TAGS_API_PATH)).toEqual([{ tags: {} }]);
  });

  it('should stay on the form and show the error when saving the tags fails', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      '/api/sqs/queues': { body: { queues: [taggedQueue] } },
      [`GET ${QUEUE_API_PATH}`]: { body: { queue: taggedQueue } },
      [`PATCH ${QUEUE_API_PATH}`]: { status: 204 },
      [`PUT ${TAGS_API_PATH}`]: {
        status: 400,
        body: errorBody('InvalidParameterValue', 'Tag keys cannot start with aws:'),
      },
    });
    renderApp(EDIT_PATH);
    const saveButton = await findSaveButton();

    // Act
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    await user.click(saveButton);

    // Assert
    expect(await screen.findByText('Tag keys cannot start with aws:')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Edit orders' })).toBeVisible();
  });
});
