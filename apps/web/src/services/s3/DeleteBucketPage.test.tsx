import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, renderApp } from '../../test/test-utils';
import { bucketRoute, mockS3Api, type MockRoute } from './s3-test-utils';

const DELETE_PATH = '/s3/buckets/demo/delete';
const EMPTY_PATH = '/s3/buckets/demo/empty';
const FIRST_PAGE_ROUTE = 'GET /api/s3/buckets/demo/objects?prefix=';
const DELETE_ROUTE = 'DELETE /api/s3/buckets/demo';
const EMPTY_ROUTE = 'POST /api/s3/buckets/demo/empty';
const LIST_ROUTE = 'GET /api/s3/buckets';

const emptyListing = { folders: [], objects: [], nextContinuationToken: null };
const filledListing = { folders: [{ prefix: 'docs/' }], objects: [], nextContinuationToken: null };

function mockBucket(routes: Record<string, MockRoute>) {
  return mockS3Api({ ...bucketRoute('demo'), [LIST_ROUTE]: { body: { buckets: [] } }, ...routes });
}

describe('DeleteBucketPage', () => {
  it('should enable Delete bucket only when the typed name matches', async () => {
    // Arrange
    const user = userEvent.setup();
    mockBucket({ [FIRST_PAGE_ROUTE]: { body: emptyListing } });
    renderApp(DELETE_PATH);
    const nameInput = await screen.findByPlaceholderText('demo');
    const deleteButton = screen.getByRole('button', { name: 'Delete bucket' });

    // Act
    await user.type(nameInput, 'dem');

    // Assert
    expect(deleteButton).toBeDisabled();
    await user.type(nameInput, 'o');
    expect(deleteButton).toBeEnabled();
  });

  it('should delete the bucket and confirm it on the bucket list', async () => {
    // Arrange
    const user = userEvent.setup();
    const api = mockBucket({
      [FIRST_PAGE_ROUTE]: { body: emptyListing },
      [DELETE_ROUTE]: { status: 204 },
    });
    renderApp(DELETE_PATH);
    await user.type(await screen.findByPlaceholderText('demo'), 'demo');

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete bucket' }));

    // Assert
    expect(await screen.findByText('Successfully deleted bucket "demo".')).toBeInTheDocument();
    expect(await screen.findByText('No buckets')).toBeInTheDocument();
    expect(api.requestsTo(DELETE_ROUTE)).toHaveLength(1);
  });

  it('should block deletion and link to Empty bucket when the bucket has objects', async () => {
    // Arrange
    const user = userEvent.setup();
    mockBucket({ [FIRST_PAGE_ROUTE]: { body: filledListing } });
    renderApp(DELETE_PATH);

    // Act
    await user.type(await screen.findByPlaceholderText('demo'), 'demo');

    // Assert
    expect(
      await screen.findByText(/This bucket is not empty. Buckets must be empty/),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Empty bucket' })).toHaveAttribute(
      'href',
      '/s3/buckets/demo/empty',
    );
    expect(screen.getByRole('button', { name: 'Delete bucket' })).toBeDisabled();
  });

  it('should show the not empty error when the emulator refuses the deletion', async () => {
    // Arrange
    const user = userEvent.setup();
    mockBucket({
      [FIRST_PAGE_ROUTE]: { body: emptyListing },
      [DELETE_ROUTE]: {
        status: 409,
        body: errorBody('BucketNotEmpty', 'The bucket you tried to delete is not empty'),
      },
    });
    renderApp(DELETE_PATH);
    await user.type(await screen.findByPlaceholderText('demo'), 'demo');

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete bucket' }));

    // Assert
    expect(
      await screen.findByText(/This bucket is not empty. Buckets must be empty/),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Delete bucket/ })).toBeInTheDocument();
  });
});

describe('EmptyBucketPage', () => {
  it('should empty the bucket after the confirmation and show the deleted count', async () => {
    // Arrange
    const user = userEvent.setup();
    const api = mockBucket({ [EMPTY_ROUTE]: { body: { deletedCount: 4, failed: [] } } });
    renderApp(EMPTY_PATH);
    const emptyButton = await screen.findByRole('button', { name: 'Empty' });
    expect(emptyButton).toBeDisabled();
    await user.type(screen.getByPlaceholderText('permanently delete'), 'permanently delete');

    // Act
    await user.click(emptyButton);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Empty bucket: status' }),
    ).toBeInTheDocument();
    expect(screen.getByText('4 objects')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Exit' })).toBeInTheDocument();
    expect(api.requestsTo(EMPTY_ROUTE)).toHaveLength(1);
  });
});
