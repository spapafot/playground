import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import type { QueueDetail } from '../../../api/types';
import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createQueueDetail } from '../sqs-test-data';

const EDIT_PATH = '/sqs/queues/orders/edit';
const QUEUE_API_PATH = '/api/sqs/queues/orders';

const taggedQueue = createQueueDetail({ tags: { team: 'checkout' } });
const LOADED = { attributes: taggedQueue.attributes, tags: taggedQueue.tags };

function mockEditApi(queue: QueueDetail) {
  return mockApi({
    '/api/sqs/queues': { body: { queues: [queue] } },
    [`GET ${QUEUE_API_PATH}`]: { body: { queue } },
    [`PATCH ${QUEUE_API_PATH}`]: { status: 204 },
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
    expect(getRequestBodies(fetchMock, 'PATCH', QUEUE_API_PATH)).toEqual([
      { attributes: { VisibilityTimeout: '45' }, loaded: LOADED },
    ]);
  });

  it('should send nothing and go back when nothing changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditApi(
      createQueueDetail({
        attributes: { ...taggedQueue.attributes, MaximumMessageSize: '1500' },
        tags: { 'aws:owner': 'stack' },
      }),
    );
    renderApp(EDIT_PATH);
    expect(await screen.findByText('Tags of AWS services')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'orders' })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', QUEUE_API_PATH)).toHaveLength(0);
  });

  it('should keep the typed policy when it changed elsewhere, and save it the second time', async () => {
    // Arrange
    const user = userEvent.setup();
    const attributesWith = (policy: string) => ({ ...taggedQueue.attributes, Policy: policy });
    const queue = { ...taggedQueue, attributes: attributesWith('{"Id":"opened"}') };
    const changedQueue = { ...taggedQueue, attributes: attributesWith('{"Id":"from-the-cli"}') };
    const fetchMock = mockApi({
      '/api/sqs/queues': { body: { queues: [queue] } },
      ...changedElsewhere({
        read: `GET ${QUEUE_API_PATH}`,
        save: `PATCH ${QUEUE_API_PATH}`,
        before: { queue },
        after: { queue: changedQueue },
      }),
    });
    renderApp(EDIT_PATH);
    const editor = await screen.findByLabelText('JSON');
    fireEvent.change(editor, { target: { value: '{"Id":"typed"}' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText('The access policy changed since you opened this page'),
    ).toBeVisible();
    expect(screen.getByLabelText('Stored access policy')).toHaveTextContent('from-the-cli');
    expect(editor).toHaveValue('{"Id":"typed"}');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Queue orders updated successfully.')).toBeInTheDocument();
    const attributes = { Policy: '{"Id":"typed"}' };
    expect(getRequestBodies(fetchMock, 'PATCH', QUEUE_API_PATH)).toEqual([
      { attributes, loaded: { attributes: queue.attributes, tags: queue.tags } },
      { attributes, loaded: { attributes: changedQueue.attributes, tags: queue.tags } },
    ]);
  });

  it('should keep the source queues that the list does not offer when one is added', async () => {
    // Arrange
    const user = userEvent.setup();
    const deletedQueueArn = 'arn:aws:sqs:us-east-1:111111111111:deleted';
    const queue = createQueueDetail({
      attributes: {
        ...taggedQueue.attributes,
        RedriveAllowPolicy: JSON.stringify({
          redrivePermission: 'byQueue',
          sourceQueueArns: [deletedQueueArn],
        }),
      },
    });
    const newSource = createQueueDetail({ name: 'payments', arn: `${queue.arn}-payments` });
    const fetchMock = mockApi({
      '/api/sqs/queues': { body: { queues: [queue, newSource] } },
      [`GET ${QUEUE_API_PATH}`]: { body: { queue } },
      [`PATCH ${QUEUE_API_PATH}`]: { status: 204 },
    });
    renderApp(EDIT_PATH);
    const saveButton = await findSaveButton();

    // Act
    const storedSource = screen.getByText(deletedQueueArn);
    await user.click(screen.getByRole('button', { name: /Source queues/ }));
    await user.click(await screen.findByRole('option', { name: /payments/ }));
    await user.click(saveButton);

    // Assert
    expect(storedSource).toBeDefined();
    expect(await screen.findByText('Queue orders updated successfully.')).toBeInTheDocument();
    const [body] = getRequestBodies(fetchMock, 'PATCH', QUEUE_API_PATH) as {
      attributes: Record<string, string>;
    }[];
    expect(JSON.parse(body?.attributes.RedriveAllowPolicy ?? '')).toEqual({
      redrivePermission: 'byQueue',
      sourceQueueArns: [deletedQueueArn, newSource.arn],
    });
  });

  it('should send the edited tags with those that the page was opened with', async () => {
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
    expect(getRequestBodies(fetchMock, 'PATCH', QUEUE_API_PATH)).toEqual([
      { attributes: {}, tags: { team: 'checkout', env: 'dev' }, loaded: LOADED },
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
    expect(getRequestBodies(fetchMock, 'PATCH', QUEUE_API_PATH)).toEqual([
      { attributes: {}, tags: {}, loaded: LOADED },
    ]);
  });

  it('should stay on the form and show the error when the save fails', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      '/api/sqs/queues': { body: { queues: [taggedQueue] } },
      [`GET ${QUEUE_API_PATH}`]: { body: { queue: taggedQueue } },
      [`PATCH ${QUEUE_API_PATH}`]: {
        status: 400,
        body: errorBody('InvalidParameterValue', 'Too many tags'),
      },
    });
    renderApp(EDIT_PATH);
    const saveButton = await findSaveButton();

    // Act
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    await user.click(saveButton);

    // Assert
    expect(await screen.findByText('Too many tags')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Edit orders' })).toBeVisible();
  });
});
