import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { errorBody, renderApp } from '../../../test/test-utils';
import { bucketRoute, mockS3Api } from '../s3-test-utils';

const OBJECT_PATH = '/s3/buckets/demo/object?prefix=docs%2Fhello.txt';
const OBJECT_ROUTE = 'GET /api/s3/buckets/demo/object?key=docs%2Fhello.txt';

const object = {
  key: 'docs/hello.txt',
  size: 17,
  contentType: 'text/plain',
  lastModified: '2026-11-14T08:49:58.000Z',
  etag: '"5d2bff1f8cbdebc3f7b899f01b182894"',
  storageClass: null,
  versionId: null,
  metadata: { owner: 'me' },
  systemMetadata: { 'Content-Type': 'text/plain' },
  tags: { team: 'docs' },
  serverSideEncryption: 'AES256',
  owner: 'playground',
};

describe('ObjectPage', () => {
  describe('when the object exists', () => {
    it('should show the overview, storage class, encryption, tags and metadata', async () => {
      // Arrange
      mockS3Api({ ...bucketRoute('demo'), [OBJECT_ROUTE]: { body: { object } } });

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
      mockS3Api({ ...bucketRoute('demo'), [OBJECT_ROUTE]: { body: { object } } });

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
      mockS3Api({ ...bucketRoute('demo'), [OBJECT_ROUTE]: { body: { object } } });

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
