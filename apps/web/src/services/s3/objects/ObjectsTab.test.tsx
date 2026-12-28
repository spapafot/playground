import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { errorBody, renderApp } from '../../../test/test-utils';
import { createPermissions, PERMISSIONS_ROUTE } from '../permissions/permissions-test-data';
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

    it('should keep download and open off for an archived object, with the reason', async () => {
      // Arrange
      const user = userEvent.setup();
      const archived = { ...rootListing.objects[0], key: 'old.txt', storageClass: 'GLACIER' };
      mockBucket({ [ROOT_LISTING_ROUTE]: { body: { ...rootListing, objects: [archived] } } });
      renderApp(BUCKET_PATH);

      // Act
      await user.click(await screen.findByRole('checkbox', { name: 'Select old.txt' }));

      // Assert
      for (const name of ['Download', 'Open']) {
        const button = screen.getByRole('button', { name });
        expect(button).toHaveAttribute('aria-disabled', 'true');
        expect(button).toHaveAccessibleDescription(
          /Glacier Flexible Retrieval storage class can't be downloaded or opened/,
        );
      }
      expect(screen.queryByRole('link', { name: 'Download' })).not.toBeInTheDocument();
    });

    it('should turn download on by itself once the restore of an archived object is done', async () => {
      // Arrange
      const user = userEvent.setup();
      let isOngoing = true;
      mockBucket({
        [ROOT_LISTING_ROUTE]: () => ({
          body: {
            ...rootListing,
            objects: [
              {
                ...rootListing.objects[0],
                key: 'old.txt',
                storageClass: 'GLACIER',
                restore: { isOngoing, expiresAt: isOngoing ? null : '2026-12-30T00:00:00.000Z' },
              },
            ],
          },
        }),
      });
      renderApp(BUCKET_PATH);
      await user.click(await screen.findByRole('checkbox', { name: 'Select old.txt' }));
      expect(screen.getByRole('button', { name: 'Download' })).toHaveAccessibleDescription(
        /The object is being restored/,
      );

      // Act
      isOngoing = false;

      // Assert
      expect(
        await screen.findByRole('link', { name: 'Download' }, { timeout: 5_000 }),
      ).toBeInTheDocument();
    });

    it.each([
      { ownership: 'BucketOwnerEnforced', isOff: true },
      { ownership: 'BucketOwnerPreferred', isOff: false },
    ] as const)(
      'should turn Make public using ACL off only while ACLs are disabled ($ownership)',
      async ({ ownership, isOff }) => {
        // Arrange
        const user = userEvent.setup();
        mockBucket({
          [ROOT_LISTING_ROUTE]: { body: rootListing },
          [PERMISSIONS_ROUTE]: {
            body: createPermissions({ ownership: { status: 'ok', value: ownership } }),
          },
        });
        renderApp(BUCKET_PATH);
        await user.click(await screen.findByRole('checkbox', { name: 'Select index.html' }));

        // Act
        await user.click(screen.getByRole('button', { name: 'Actions' }));

        // Assert
        await waitFor(() => {
          const item = screen.getByRole('menuitem', { name: /Make public using ACL/ });
          expect(item.getAttribute('aria-disabled') === 'true').toBe(isOff);
        });
      },
    );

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

  describe('when versions are shown', () => {
    const versionsRoute = 'GET /api/s3/buckets/demo/object-versions?prefix=';
    const version = { key: 'a.txt', size: 5, lastModified: null, etag: null, storageClass: null };

    it('should render a delete marker without a React key warning', async () => {
      // Arrange
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      mockS3Api({
        ...bucketRoute('demo'),
        [ROOT_LISTING_ROUTE]: { body: rootListing },
        [versionsRoute]: {
          body: {
            folders: [],
            versions: [{ ...version, versionId: 'v2', isLatest: true, isDeleteMarker: true }],
            nextMarker: null,
          },
        },
      });
      const user = userEvent.setup();
      renderApp('/s3/buckets/demo');
      await screen.findByRole('link', { name: 'index.html' });

      // Act
      await user.click(screen.getByRole('checkbox', { name: 'Show versions' }));

      // Assert
      expect(await screen.findByText('Delete marker')).toBeInTheDocument();
      const keyWarnings = consoleError.mock.calls.filter((call) =>
        String(call[0]).includes('unique "key" prop'),
      );
      consoleError.mockRestore();
      expect(keyWarnings).toEqual([]);
    });

    it('should turn download on by itself once the restore of a version is done', async () => {
      // Arrange
      let isOngoing = true;
      mockS3Api({
        ...bucketRoute('demo'),
        [ROOT_LISTING_ROUTE]: { body: rootListing },
        [versionsRoute]: () => ({
          body: {
            folders: [],
            versions: [
              {
                ...version,
                versionId: 'v1',
                storageClass: 'GLACIER',
                isLatest: true,
                isDeleteMarker: false,
                restore: { isOngoing, expiresAt: isOngoing ? null : '2026-12-30T00:00:00.000Z' },
              },
            ],
            nextMarker: null,
          },
        }),
      });
      const user = userEvent.setup();
      renderApp('/s3/buckets/demo');
      await user.click(await screen.findByRole('checkbox', { name: 'Show versions' }));
      await user.click(await screen.findByRole('checkbox', { name: 'Select a.txt version v1' }));
      expect(screen.getByRole('button', { name: 'Download' })).toHaveAccessibleDescription(
        /The object is being restored/,
      );

      // Act
      isOngoing = false;

      // Assert
      expect(
        await screen.findByRole('link', { name: 'Download' }, { timeout: 5_000 }),
      ).toBeInTheDocument();
    });

    it('should list every version and keep edits for current objects only', async () => {
      // Arrange
      mockS3Api({
        ...bucketRoute('demo'),
        [ROOT_LISTING_ROUTE]: { body: rootListing },
        [versionsRoute]: {
          body: {
            folders: [],
            versions: [
              { ...version, versionId: 'v2', isLatest: true, isDeleteMarker: true },
              { ...version, versionId: 'v1', isLatest: false, isDeleteMarker: false },
            ],
            nextMarker: null,
          },
        },
      });
      const user = userEvent.setup();
      renderApp('/s3/buckets/demo');
      await screen.findByRole('link', { name: 'index.html' });

      // Act
      await user.click(screen.getByRole('checkbox', { name: 'Show versions' }));
      await user.click(await screen.findByRole('checkbox', { name: 'Select a.txt version v1' }));
      await user.click(screen.getByRole('button', { name: 'Actions' }));

      // Assert
      expect(screen.getByText('Delete marker')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'a.txt' })).toHaveAttribute(
        'href',
        '/s3/buckets/demo/object?prefix=a.txt&versionId=v1',
      );
      expect(screen.getByRole('menuitem', { name: 'Copy' })).not.toHaveAttribute('aria-disabled');
      expect(screen.getByRole('menuitem', { name: /Edit storage class/ })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });
  });

  describe('when the URL asks for versions', () => {
    const versionsRoute = 'GET /api/s3/buckets/demo/object-versions?prefix=';
    const versions = {
      folders: [],
      versions: [
        {
          key: 'a.txt',
          versionId: 'v1',
          isLatest: true,
          isDeleteMarker: false,
          size: 5,
          lastModified: null,
          etag: null,
          storageClass: null,
        },
      ],
      nextMarker: null,
    };

    it('should open with the versions shown', async () => {
      // Arrange
      mockS3Api({ ...bucketRoute('demo'), [versionsRoute]: { body: versions } });

      // Act
      renderApp('/s3/buckets/demo?showversions=true');

      // Assert
      expect(await screen.findByRole('columnheader', { name: /Version ID/ })).toBeInTheDocument();
      expect(screen.getByRole('checkbox', { name: 'Show versions' })).toBeChecked();
    });

    it('should show the versions again after an action page is cancelled', async () => {
      // Arrange
      mockS3Api({ ...bucketRoute('demo'), [versionsRoute]: { body: versions } });
      const user = userEvent.setup();
      renderApp('/s3/buckets/demo?showversions=true');
      await user.click(await screen.findByRole('checkbox', { name: 'Select a.txt version v1' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      await user.click(await screen.findByRole('button', { name: 'Cancel' }));

      // Assert
      expect(await screen.findByRole('columnheader', { name: /Version ID/ })).toBeInTheDocument();
      expect(screen.getByRole('checkbox', { name: 'Show versions' })).toBeChecked();
    });
  });

  describe('when the bucket is a directory bucket', () => {
    it('should not offer to show versions', async () => {
      // Arrange
      const bucketName = 'demo--use1-az4--x-s3';
      mockS3Api({
        ...bucketRoute(bucketName),
        [`GET /api/s3/buckets/${bucketName}/objects?prefix=`]: { body: rootListing },
      });

      // Act
      renderApp(`/s3/buckets/${bucketName}`);

      // Assert
      expect(await screen.findByRole('link', { name: 'index.html' })).toBeInTheDocument();
      expect(screen.queryByRole('checkbox', { name: 'Show versions' })).not.toBeInTheDocument();
    });
  });

  describe('when a presigned URL is shared', () => {
    it('should create a link for the chosen time', async () => {
      // Arrange
      const presignRoute = 'POST /api/s3/buckets/demo/object/presigned-url?key=index.html';
      const api = mockS3Api({
        ...bucketRoute('demo'),
        [ROOT_LISTING_ROUTE]: { body: rootListing },
        [presignRoute]: {
          status: 201,
          body: { url: 'https://127.0.0.1/demo/index.html?sig', expiresAt: null },
        },
      });
      const user = userEvent.setup();
      renderApp('/s3/buckets/demo');
      await user.click(await screen.findByRole('checkbox', { name: 'Select index.html' }));
      await user.click(screen.getByRole('button', { name: 'Actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Share with a presigned URL' }));
      const dialog = screen.getByRole('dialog');
      await user.click(within(dialog).getByRole('radio', { name: 'Hours' }));
      const hours = within(dialog).getByRole('spinbutton', { name: /Number of hours/ });

      // Act
      await user.type(hours, '13');
      await user.click(within(dialog).getByRole('button', { name: 'Create presigned URL' }));
      expect(
        within(dialog).getByText('Enter a whole number between 1 and 12.'),
      ).toBeInTheDocument();
      await user.clear(hours);
      await user.type(hours, '2');
      await user.click(within(dialog).getByRole('button', { name: 'Create presigned URL' }));

      // Assert
      expect(
        await within(dialog).findByText('https://127.0.0.1/demo/index.html?sig'),
      ).toBeInTheDocument();
      expect(api.requestsTo(presignRoute)[0]?.body).toEqual({ expiresInSeconds: 7200 });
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
