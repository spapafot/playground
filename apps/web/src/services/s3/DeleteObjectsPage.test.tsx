import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, renderApp } from '../../test/test-utils';
import { bucketRoute, mockS3Api, type MockRoute } from './s3-test-utils';

const BUCKET_PATH = '/s3/buckets/demo';
const ROOT_LISTING_ROUTE = 'GET /api/s3/buckets/demo/objects?prefix=';
const DELETE_ROUTE = 'DELETE /api/s3/buckets/demo/objects';

const rootListing = {
  folders: [{ prefix: 'docs/' }],
  objects: [
    { key: 'index.html', size: 2458, lastModified: null, etag: '"abc"', storageClass: null },
  ],
  nextContinuationToken: null,
};

/** Selects both rows on the Objects tab and opens the Delete objects page with them. */
async function openDeletePage(deleteRoute: MockRoute) {
  const user = userEvent.setup();
  const api = mockS3Api({
    ...bucketRoute('demo'),
    [ROOT_LISTING_ROUTE]: { body: rootListing },
    [DELETE_ROUTE]: deleteRoute,
  });
  renderApp(BUCKET_PATH);
  await user.click(await screen.findByRole('checkbox', { name: 'Select index.html' }));
  await user.click(screen.getByRole('checkbox', { name: 'Select docs/' }));
  await user.click(screen.getByRole('button', { name: 'Delete' }));
  await screen.findByRole('heading', { level: 1, name: /Delete objects/ });
  return { user, api };
}

describe('DeleteObjectsPage', () => {
  it('should list the selected objects and keep the button disabled until confirmed', async () => {
    // Arrange
    const { user } = await openDeletePage({ body: { deletedCount: 3 } });
    const deleteButton = screen.getByRole('button', { name: 'Delete objects' });

    // Act
    await user.type(screen.getByPlaceholderText('permanently delete'), 'permanently');

    // Assert
    expect(screen.getByRole('link', { name: 'index.html' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'docs/' })).toBeInTheDocument();
    expect(deleteButton).toBeDisabled();
    await user.type(screen.getByPlaceholderText('permanently delete'), ' delete');
    expect(deleteButton).toBeEnabled();
  });

  it('should send file keys and folder prefixes, then show the status summary', async () => {
    // Arrange
    const { user, api } = await openDeletePage({ body: { deletedCount: 3 } });
    await user.type(screen.getByPlaceholderText('permanently delete'), 'permanently delete');

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete objects' }));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Delete objects: status' }),
    ).toBeInTheDocument();
    expect(api.requestsTo(DELETE_ROUTE)[0]?.body).toEqual({
      keys: ['index.html'],
      prefixes: ['docs/'],
    });
    expect(screen.getByText('3 objects')).toBeInTheDocument();
    expect(screen.getByText('0 objects')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });

  it('should report the failure in the status summary when the API fails', async () => {
    // Arrange
    const { user } = await openDeletePage({
      status: 500,
      body: errorBody('InternalError', 'Delete exploded'),
    });
    await user.type(screen.getByPlaceholderText('permanently delete'), 'permanently delete');

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete objects' }));

    // Assert
    expect(await screen.findByText('Delete exploded')).toBeInTheDocument();
    expect(screen.getByText('2 objects')).toBeInTheDocument();
  });

  it('should return to the bucket when opened without a selection', async () => {
    // Arrange
    mockS3Api({ ...bucketRoute('demo'), [ROOT_LISTING_ROUTE]: { body: rootListing } });

    // Act
    renderApp('/s3/buckets/demo/object/delete');

    // Assert
    expect(await screen.findByRole('link', { name: 'index.html' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /demo/ })).toBeInTheDocument();
  });
});
