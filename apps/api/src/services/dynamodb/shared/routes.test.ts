import { ListBucketsCommand, S3Client } from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestContext } from '../dynamodb-test-fixtures.js';
import { createRouteTestApp } from '../dynamodb-route-test-utils.js';
import { createSharedRoutes } from './routes.js';

const s3Mock = mockClient(S3Client);

describe('Shared routes', () => {
  beforeEach(() => {
    s3Mock.reset();
  });

  it('should list the S3 buckets for the Browse S3 dialog', async () => {
    // Arrange
    s3Mock.on(ListBucketsCommand).resolves({
      Buckets: [{ Name: 'exports', CreationDate: new Date('2026-12-01T00:00:00.000Z') }, {}],
    });
    const app = createRouteTestApp(createSharedRoutes(createTestContext()));

    // Act
    const response = await app.request('/s3-buckets');

    // Assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      buckets: [
        { name: 'exports', createdAt: '2026-12-01T00:00:00.000Z' },
        { name: '', createdAt: null },
      ],
    });
  });
});
