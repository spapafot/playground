import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, renderApp } from '../../../test/test-utils';
import { createObject, OBJECT_ROUTE } from '../object-test-data';
import {
  createPermissions,
  OWNER_ONLY_ACL,
  PERMISSIONS_ROUTE,
} from '../permissions/permissions-test-data';
import { createProperties, PROPERTIES_ROUTE } from '../properties/properties-test-data';
import { bucketRoute, createTestBucket, mockS3Api, type MockRoute } from '../s3-test-utils';
import type { ObjectDetail } from '../s3-types';

const OBJECT_PATH = '/s3/buckets/demo/object?prefix=docs%2Fhello.txt';
/** The object page with everything its Properties tab loads. */
function mockObjectPage(
  overrides: Partial<ObjectDetail> = {},
  routes: Record<string, MockRoute> = {},
) {
  return mockS3Api({
    ...bucketRoute('demo'),
    [OBJECT_ROUTE]: { body: { object: createObject(overrides) } },
    [PROPERTIES_ROUTE]: { body: createProperties() },
    ...routes,
  });
}

describe('ObjectPage', () => {
  describe('when the object exists', () => {
    it('should show the overview, storage class, encryption, tags and metadata', async () => {
      // Arrange
      mockObjectPage();

      // Act
      renderApp(OBJECT_PATH);

      // Assert
      expect(await screen.findByText('s3://demo/docs/hello.txt')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: /hello.txt/ })).toBeInTheDocument();
      expect(screen.getByText('arn:aws:s3:::demo/docs/hello.txt')).toBeInTheDocument();
      expect(screen.getByText('5d2bff1f8cbdebc3f7b899f01b182894')).toBeInTheDocument();
      expect(screen.getByText('17.0 B')).toBeInTheDocument();
      expect(screen.getByText('Standard')).toBeInTheDocument();
      expect(
        screen.getByText('Server-side encryption with Amazon S3 managed keys (SSE-S3)'),
      ).toBeInTheDocument();
      expect(screen.getByText('team')).toBeInTheDocument();
      expect(screen.getByText('x-amz-meta-owner')).toBeInTheDocument();
      expect(screen.getByText('System defined')).toBeInTheDocument();
    });

    it('should set the document title and one breadcrumb per folder', async () => {
      // Arrange
      mockObjectPage();

      // Act
      renderApp(OBJECT_PATH);

      // Assert
      await screen.findByText('s3://demo/docs/hello.txt');
      expect(document.title).toBe('docs/hello.txt - Object in S3 bucket demo | S3 | us-east-1');
      const breadcrumbs = screen.getByRole('navigation', { name: 'Breadcrumbs' });
      expect(within(breadcrumbs).getByRole('link', { name: 'docs/' })).toHaveAttribute(
        'href',
        '/s3/buckets/demo?prefix=docs%2F',
      );
      expect(within(breadcrumbs).getByRole('link', { name: 'demo' })).toHaveAttribute(
        'href',
        '/s3/buckets/demo',
      );
    });

    it('should link Download and Open to the download endpoint', async () => {
      // Arrange
      mockObjectPage();

      // Act
      renderApp(OBJECT_PATH);

      // Assert
      expect(await screen.findByRole('link', { name: 'Download' })).toHaveAttribute(
        'href',
        '/api/s3/buckets/demo/object/download?key=docs%2Fhello.txt&disposition=attachment',
      );
      expect(screen.getByRole('link', { name: 'Open' })).toHaveAttribute(
        'href',
        '/api/s3/buckets/demo/object/download?key=docs%2Fhello.txt&disposition=inline',
      );
    });
  });

  describe('Properties tab', () => {
    it('should show management settings, checksum and Object Lock', async () => {
      // Arrange
      mockObjectPage(
        {
          replicationStatus: 'COMPLETED',
          expiration: { date: '2026-12-28T00:00:00.000Z', ruleName: 'old files' },
          retention: { mode: 'GOVERNANCE', retainUntil: '2027-01-01T00:00:00.000Z' },
        },
        {
          [PROPERTIES_ROUTE]: {
            body: createProperties({
              objectLock: { status: 'ok', value: { enabled: true, defaultRetention: null } },
            }),
          },
        },
      );

      // Act
      renderApp(OBJECT_PATH);

      // Assert
      expect(await screen.findByText('old files')).toBeInTheDocument();
      expect(screen.getByText('Completed')).toBeInTheDocument();
      expect(screen.getByText('DUoRhQ==')).toBeInTheDocument();
      expect(screen.getByText('Full object')).toBeInTheDocument();
      expect(screen.getByText('Governance')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Edit legal hold' })).toBeEnabled();
    });

    it.each([
      { restore: null, isReadable: false },
      { restore: { isOngoing: true, expiresAt: null }, isReadable: false },
      { restore: { isOngoing: false, expiresAt: '2027-01-01T00:00:00.000Z' }, isReadable: true },
    ])(
      'should offer Download and Open for an archived object only once it is restored ($restore)',
      async ({ restore, isReadable }) => {
        // Arrange
        mockObjectPage({ storageClass: 'DEEP_ARCHIVE', restore });

        // Act
        renderApp(OBJECT_PATH);
        await screen.findByText('s3://demo/docs/hello.txt');

        // Assert
        for (const name of ['Download', 'Open']) {
          expect(screen.queryAllByRole('link', { name })).toHaveLength(isReadable ? 1 : 0);
        }
      },
    );

    it('should offer Download by itself once a running restore is done', async () => {
      // Arrange
      let restore: ObjectDetail['restore'] = { isOngoing: true, expiresAt: null };
      mockObjectPage(
        {},
        {
          [OBJECT_ROUTE]: () => ({
            body: { object: createObject({ storageClass: 'GLACIER', restore }) },
          }),
        },
      );
      renderApp(OBJECT_PATH);
      await screen.findByText('s3://demo/docs/hello.txt');

      // Act
      restore = { isOngoing: false, expiresAt: '2027-01-01T00:00:00.000Z' };

      // Assert
      expect(
        await screen.findByRole('link', { name: 'Download' }, { timeout: 5_000 }),
      ).toBeInTheDocument();
    });

    it('should offer a restore for an archived object', async () => {
      // Arrange
      mockObjectPage({ storageClass: 'GLACIER' });
      const user = userEvent.setup();
      renderApp(OBJECT_PATH);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Initiate restore object' }));

      // Assert
      expect(
        await screen.findByRole('heading', { level: 1, name: /Initiate restore/ }),
      ).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'hello.txt' })).toBeInTheDocument();
    });

    it('should edit the tags of an object and return to its page', async () => {
      // Arrange
      mockObjectPage();
      const user = userEvent.setup();
      renderApp(OBJECT_PATH);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Edit Tags' }));
      await user.click(await screen.findByRole('button', { name: 'Cancel' }));

      // Assert
      expect(await screen.findByText('s3://demo/docs/hello.txt')).toBeInTheDocument();
    });

    it('should not edit the copied settings of an older version', async () => {
      // Arrange
      const versionRoute = `${OBJECT_ROUTE}&versionId=v1`;
      mockObjectPage({}, { [versionRoute]: { body: { object: createObject() } } });

      // Act
      renderApp(`${OBJECT_PATH}&versionId=v1`);

      // Assert
      const editStorageClass = await screen.findByRole('button', { name: 'Edit Storage class' });
      expect(editStorageClass).toHaveAttribute('aria-disabled', 'true');
      expect(screen.getByRole('button', { name: 'Edit Tags' })).toBeEnabled();
      expect(screen.getByText('Version ID: v1')).toBeInTheDocument();
    });
  });

  describe('Permissions tab', () => {
    it('should show the ACL of the object, read-only while ACLs are disabled', async () => {
      // Arrange
      mockObjectPage(
        {},
        {
          [PERMISSIONS_ROUTE]: {
            body: createPermissions({ ownership: { status: 'ok', value: 'BucketOwnerEnforced' } }),
          },
          'GET /api/s3/buckets/demo/object/acl?key=docs%2Fhello.txt': {
            body: { acl: OWNER_ONLY_ACL },
          },
        },
      );

      // Act
      renderApp(`${OBJECT_PATH}&tab=permissions`);

      // Assert
      const acl = await screen.findByRole('table', { name: 'Access control list' });
      expect(within(acl).getByText('Object owner (your AWS account)')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Edit access control list (ACL)' }),
      ).toHaveAttribute('aria-disabled', 'true');
    });
  });

  describe('Versions tab', () => {
    const version = { key: 'docs/hello.txt', lastModified: null, etag: null, storageClass: null };

    it('should read the versions again while one of them is being restored', async () => {
      // Arrange
      const versionsRoute = 'GET /api/s3/buckets/demo/object/versions?key=docs%2Fhello.txt';
      let isOngoing = true;
      const api = mockObjectPage(
        {},
        {
          [versionsRoute]: () => {
            const restore = { isOngoing, expiresAt: null };
            isOngoing = false;
            const current = { ...version, versionId: 'v2', size: 17, isLatest: true };
            return { body: { versions: [{ ...current, isDeleteMarker: false, restore }] } };
          },
        },
      );

      // Act
      renderApp(`${OBJECT_PATH}&tab=versions`);
      await screen.findByRole('link', { name: 'v2 (Current version)' });

      // Assert
      await waitFor(() => expect(api.requestsTo(versionsRoute)).toHaveLength(2), {
        timeout: 5_000,
      });
    });

    it('should list the versions and delete the chosen one', async () => {
      // Arrange
      const deleteRoute = 'DELETE /api/s3/buckets/demo/objects';
      const api = mockObjectPage(
        {},
        {
          'GET /api/s3/buckets/demo/object/versions?key=docs%2Fhello.txt': {
            body: {
              versions: [
                { ...version, versionId: 'v2', size: 17, isLatest: true, isDeleteMarker: false },
                { ...version, versionId: 'v1', size: 0, isLatest: false, isDeleteMarker: true },
              ],
            },
          },
          [deleteRoute]: { body: { deletedCount: 1, failed: [] } },
        },
      );
      const user = userEvent.setup();
      renderApp(`${OBJECT_PATH}&tab=versions`);
      expect(await screen.findByRole('link', { name: 'v2 (Current version)' })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'v1' })).not.toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('checkbox', { name: 'Select v1' }));
      await user.click(screen.getByRole('button', { name: 'Actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
      await user.type(
        await screen.findByPlaceholderText('permanently delete'),
        'permanently delete',
      );
      await user.click(screen.getByRole('button', { name: 'Delete objects' }));

      // Assert
      await waitFor(() =>
        expect(api.requestsTo(deleteRoute)[0]?.body).toEqual({
          keys: [],
          versions: [{ key: 'docs/hello.txt', versionId: 'v1' }],
          prefixes: [],
        }),
      );
    });
  });

  describe('when the bucket is a directory bucket', () => {
    const bucketName = 'demo--use1-az4--x-s3';
    const directoryObjectPath = `/s3/buckets/${bucketName}/object?prefix=docs%2Fhello.txt`;

    const bucketArn = `arn:aws:s3express:us-east-1:000000000000:bucket/${bucketName}`;

    function mockDirectoryObjectPage() {
      mockS3Api({
        [`GET /api/s3/buckets/${bucketName}`]: {
          body: { bucket: { ...createTestBucket(bucketName), arn: bucketArn } },
        },
        [OBJECT_ROUTE.replace('/demo/', `/${bucketName}/`)]: {
          body: { object: createObject({ storageClass: 'EXPRESS_ONEZONE' }) },
        },
        [PROPERTIES_ROUTE.replace('/demo/', `/${bucketName}/`)]: { body: createProperties() },
      });
    }

    it.each(['versions', 'permissions'])(
      'should leave out the %s tab and open Properties instead',
      async (tabId) => {
        // Arrange
        mockDirectoryObjectPage();

        // Act
        renderApp(`${directoryObjectPath}&tab=${tabId}`);

        // Assert
        expect(await screen.findByRole('tab', { name: 'Properties' })).toHaveAttribute(
          'aria-selected',
          'true',
        );
        expect(screen.queryByRole('tab', { name: 'Versions' })).not.toBeInTheDocument();
        expect(screen.queryByRole('tab', { name: 'Permissions' })).not.toBeInTheDocument();
      },
    );

    it('should show the directory bucket forms of the ARN and the Object URL', async () => {
      // Arrange
      mockDirectoryObjectPage();

      // Act
      renderApp(directoryObjectPath);

      // Assert
      expect(await screen.findByText(`${bucketArn}/docs/hello.txt`)).toBeInTheDocument();
      expect(
        screen.getByRole('link', {
          name: (name) =>
            name.startsWith(
              `https://${bucketName}.s3express-use1-az4.us-east-1.amazonaws.com/docs/hello.txt`,
            ),
        }),
      ).toBeInTheDocument();
    });

    it('should lead back to the directory bucket and highlight Directory buckets', async () => {
      // Arrange
      mockDirectoryObjectPage();

      // Act
      renderApp(directoryObjectPath);

      // Assert
      await screen.findByText('Express One Zone');
      const breadcrumbs = within(screen.getByRole('navigation', { name: 'Breadcrumbs' }));
      expect(breadcrumbs.getByRole('link', { name: 'Directory buckets' })).toHaveAttribute(
        'href',
        '/s3/directory-buckets',
      );
      expect(breadcrumbs.getByRole('link', { name: bucketName })).toHaveAttribute(
        'href',
        `/s3/directory-buckets/${bucketName}`,
      );
      const navigation = within(screen.getByRole('navigation', { name: 'Service navigation' }));
      expect(navigation.getByRole('link', { name: 'Directory buckets' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      expect(navigation.getByRole('link', { name: 'General purpose buckets' })).not.toHaveAttribute(
        'aria-current',
      );
    });

    it('should leave out the tags, Object Lock and the actions S3 refuses there', async () => {
      // Arrange
      mockDirectoryObjectPage();
      const user = userEvent.setup();
      renderApp(directoryObjectPath);
      await screen.findByText('Express One Zone');

      // Act
      await user.click(screen.getByRole('button', { name: 'Object actions' }));

      // Assert
      expect(screen.getByRole('menuitem', { name: 'Edit metadata' })).toBeInTheDocument();
      const refusedActions = [
        'Edit storage class',
        'Edit server-side encryption',
        'Edit tags',
        'Make public using ACL',
      ];
      for (const action of refusedActions) {
        expect(screen.queryByRole('menuitem', { name: action })).not.toBeInTheDocument();
      }
      expect(
        screen.queryByRole('button', { name: 'Edit Server-side encryption settings' }),
      ).not.toBeInTheDocument();
      expect(screen.queryByRole('menuitem', { name: 'Initiate restore' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Edit Storage class' })).not.toBeInTheDocument();
      expect(screen.queryByRole('table', { name: 'Tags' })).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Object Lock' })).not.toBeInTheDocument();
      expect(
        screen.queryByRole('heading', { name: 'Object management overview' }),
      ).not.toBeInTheDocument();
    });
  });

  describe('when a page that directory buckets lack is opened by its address', () => {
    const bucketName = 'demo--use1-az4--x-s3';

    it.each([
      { page: 'legalhold', back: 'View the object', href: `/s3/buckets/${bucketName}/object` },
      { page: 'retention', back: 'View the object', href: `/s3/buckets/${bucketName}/object` },
      { page: 'acl', back: 'View the object', href: `/s3/buckets/${bucketName}/object` },
      { page: 'encryption', back: 'View the folder', href: `/s3/directory-buckets/${bucketName}` },
      { page: 'tags', back: 'View the folder', href: `/s3/directory-buckets/${bucketName}` },
    ])('should say that $page is not available and lead back', async ({ page, back, href }) => {
      // Arrange
      mockS3Api(bucketRoute(bucketName));

      // Act
      renderApp(`/s3/buckets/${bucketName}/object/${page}?prefix=docs%2Fhello.txt`);

      // Assert
      expect(await screen.findByText('Not available for directory buckets')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: back }).getAttribute('href')).toMatch(
        new RegExp(`^${href}`),
      );
      expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
    });
  });

  describe('when the object does not exist', () => {
    it('should show a not found state with a link back to the folder', async () => {
      // Arrange
      mockS3Api({
        ...bucketRoute('demo'),
        [OBJECT_ROUTE]: {
          status: 404,
          body: errorBody('NoSuchKey', 'The specified key does not exist.'),
        },
      });

      // Act
      renderApp(OBJECT_PATH);

      // Assert
      expect(await screen.findByText('Object not found')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'View the folder' })).toHaveAttribute(
        'href',
        '/s3/buckets/demo?prefix=docs%2F',
      );
    });
  });
});
