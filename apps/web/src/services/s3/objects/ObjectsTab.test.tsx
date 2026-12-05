import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, renderApp } from '../../../test/test-utils';
import { bucketRoute, mockS3Api, type MockRoute } from '../s3-test-utils';

const BUCKET_PATH = '/s3/buckets/demo';
const ROOT_LISTING_ROUTE = 'GET /api/s3/buckets/demo/objects?prefix=';
const DOCS_LISTING_ROUTE = 'GET /api/s3/buckets/demo/objects?prefix=docs%2F';

const rootListing = {
  folders: [{ prefix: 'docs/' }],
  objects: [
    {
      key: 'index.html',
      size: 2458,
      lastModified: '2026-08-08T13:58:30.000Z',
      etag: '"abc"',
      storageClass: null,
    },
  ],
  nextContinuationToken: null,
};

const docsListing = {
  folders: [],
  objects: [
    {
      key: 'docs/hello.txt',
      size: 17,
      lastModified: '2026-08-08T13:58:30.000Z',
      etag: '"def"',
      storageClass: 'STANDARD',
    },
  ],
  nextContinuationToken: null,
};

function mockBucket(routes: Record<string, MockRoute>) {
  return mockS3Api({ ...bucketRoute('demo'), ...routes });
}

describe('Objects tab', () => {
  describe('when the bucket has folders and files', () => {
    it('should render a row for each folder and file', async () => {
      // Arrange
      mockBucket({ [ROOT_LISTING_ROUTE]: { body: rootListing } });

      // Act
      renderApp(BUCKET_PATH);

      // Assert
      const folderLink = await screen.findByRole('link', { name: 'docs/' });
      expect(folderLink).toHaveAttribute('href', '/s3/buckets/demo?prefix=docs%2F');
      const fileLink = screen.getByRole('link', { name: 'index.html' });
      expect(fileLink).toHaveAttribute('href', '/s3/buckets/demo/object?prefix=index.html');
      const fileRow = fileLink.closest('tr') as HTMLElement;
      expect(within(fileRow).getByText('html')).toBeInTheDocument();
      expect(within(fileRow).getByText('2.4 KB')).toBeInTheDocument();
      expect(within(fileRow).getByText('Standard')).toBeInTheDocument();
      expect(within(folderLink.closest('tr') as HTMLElement).getByText('Folder')).toBeVisible();
      expect(screen.getByText('(2)')).toBeInTheDocument();
    });

    it('should request the folder prefix when a folder is opened', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockBucket({
        [ROOT_LISTING_ROUTE]: { body: rootListing },
        [DOCS_LISTING_ROUTE]: { body: docsListing },
      });
      renderApp(BUCKET_PATH);

      // Act
      await user.click(await screen.findByRole('link', { name: 'docs/' }));

      // Assert
      expect(await screen.findByRole('link', { name: 'hello.txt' })).toBeInTheDocument();
      expect(api.requestsTo(DOCS_LISTING_ROUTE)).toHaveLength(1);
      expect(screen.queryByRole('link', { name: 'index.html' })).not.toBeInTheDocument();
    });

    it('should follow continuation tokens until the listing is complete', async () => {
      // Arrange
      const secondPageRoute = `${ROOT_LISTING_ROUTE}&continuationToken=page-2`;
      mockBucket({
        [ROOT_LISTING_ROUTE]: { body: { ...rootListing, nextContinuationToken: 'page-2' } },
        [secondPageRoute]: {
          body: {
            folders: [],
            objects: [{ ...rootListing.objects[0], key: 'second.txt' }],
            nextContinuationToken: null,
          },
        },
      });

      // Act
      renderApp(BUCKET_PATH);

      // Assert
      expect(await screen.findByRole('link', { name: 'second.txt' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'index.html' })).toBeInTheDocument();
    });
  });

  describe('when rows are selected', () => {
    it('should keep the selection actions disabled without a selection', async () => {
      // Arrange
      mockBucket({ [ROOT_LISTING_ROUTE]: { body: rootListing } });

      // Act
      renderApp(BUCKET_PATH);
      await screen.findByRole('link', { name: 'index.html' });

      // Assert
      for (const name of ['Copy S3 URI', 'Copy URL', 'Download', 'Open', 'Delete']) {
        expect(screen.getByRole('button', { name })).toBeDisabled();
      }
      expect(screen.getByRole('button', { name: 'Create folder' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Upload' })).toBeEnabled();
    });

    it('should enable copy, download, open and delete for one selected file', async () => {
      // Arrange
      const user = userEvent.setup();
      mockBucket({ [ROOT_LISTING_ROUTE]: { body: rootListing } });
      renderApp(BUCKET_PATH);

      // Act
      await user.click(await screen.findByRole('checkbox', { name: 'Select index.html' }));

      // Assert
      expect(screen.getByRole('button', { name: 'Copy S3 URI' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Copy URL' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();
      expect(screen.getByRole('link', { name: 'Download' })).toHaveAttribute(
        'href',
        '/api/s3/buckets/demo/object/download?key=index.html&disposition=attachment',
      );
      expect(screen.getByRole('link', { name: 'Open' })).toHaveAttribute(
        'href',
        '/api/s3/buckets/demo/object/download?key=index.html&disposition=inline',
      );
    });

    it('should keep download and open disabled for a selected folder', async () => {
      // Arrange
      const user = userEvent.setup();
      mockBucket({ [ROOT_LISTING_ROUTE]: { body: rootListing } });
      renderApp(BUCKET_PATH);

      // Act
      await user.click(await screen.findByRole('checkbox', { name: 'Select docs/' }));

      // Assert
      expect(screen.getByRole('button', { name: 'Copy S3 URI' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Download' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Open' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();
    });

    it('should allow only Delete when several rows are selected', async () => {
      // Arrange
      const user = userEvent.setup();
      mockBucket({ [ROOT_LISTING_ROUTE]: { body: rootListing } });
      renderApp(BUCKET_PATH);
      await user.click(await screen.findByRole('checkbox', { name: 'Select index.html' }));

      // Act
      await user.click(screen.getByRole('checkbox', { name: 'Select docs/' }));

      // Assert
      expect(screen.getByRole('button', { name: 'Copy S3 URI' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Download' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();
      expect(screen.getByText('(2/2)')).toBeInTheDocument();
    });
  });

  describe('when the bucket is empty', () => {
    it('should show the empty state with an Upload button', async () => {
      // Arrange
      mockBucket({
        [ROOT_LISTING_ROUTE]: { body: { folders: [], objects: [], nextContinuationToken: null } },
      });

      // Act
      renderApp(BUCKET_PATH);

      // Assert
      expect(await screen.findByText('No objects')).toBeInTheDocument();
      expect(screen.getByText("You don't have any objects in this bucket.")).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: 'Upload' })).toHaveLength(2);
    });
  });

  describe('when loading fails', () => {
    it('should show the error with a Retry button', async () => {
      // Arrange
      mockBucket({
        [ROOT_LISTING_ROUTE]: { status: 500, body: errorBody('InternalError', 'Listing broke') },
      });

      // Act
      renderApp(BUCKET_PATH);

      // Assert
      expect(await screen.findByText('Listing broke')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    });

    it('should show a not found state with a link back for a missing bucket', async () => {
      // Arrange
      mockS3Api({
        'GET /api/s3/buckets/demo': {
          status: 404,
          body: errorBody('NoSuchBucket', 'The specified bucket does not exist'),
        },
      });

      // Act
      renderApp(BUCKET_PATH);

      // Assert
      expect(await screen.findByText('Bucket not found')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'View all buckets' })).toHaveAttribute(
        'href',
        '/s3/buckets',
      );
    });
  });
});
