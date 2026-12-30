import { CloudFrontClient } from '@aws-sdk/client-cloudfront';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createTestRoutes,
  DISTRIBUTION_ID,
  fullConfig,
  mockDistribution,
  savedConfigs,
} from '../test-distribution.js';
import { toErrorResponse } from './error-response-settings.js';

const cloudFront = mockClient(CloudFrontClient);
const send = createTestRoutes();
const PATH = `/distributions/${DISTRIBUTION_ID}/error-responses`;
const config = fullConfig();
const [notFound, serverError] = config.CustomErrorResponses!.Items!;

beforeEach(() => {
  cloudFront.reset();
  mockDistribution(cloudFront, config);
});

describe('custom error responses', () => {
  it('should add one for a new code and refuse a second one for the same code', async () => {
    // Arrange
    const added = { errorCode: 403, minTtl: 0, pagePath: '/403.html', responseCode: '403' };

    // Act
    const { status, body } = await send('POST', PATH, added);
    const again = await send('POST', PATH, { ...added, errorCode: 404 });

    // Assert
    expect(status).toBe(201);
    expect(body).toEqual({ errorResponse: { errorCode: 403 } });
    expect(again.status).toBe(409);
    expect(savedConfigs(cloudFront)).toEqual([
      {
        ...config,
        CustomErrorResponses: {
          Quantity: 3,
          Items: [
            notFound,
            serverError,
            {
              ErrorCode: 403,
              ErrorCachingMinTTL: 0,
              ResponsePagePath: '/403.html',
              ResponseCode: '403',
            },
          ],
        },
      },
    ]);
  });

  it('should change only the edited one, without a page when it has none', async () => {
    // Arrange
    const loaded = toErrorResponse(notFound!);

    // Act
    await send('PUT', PATH, { ...loaded, pagePath: null, responseCode: null, loaded });

    // Assert
    expect(savedConfigs(cloudFront)).toEqual([
      {
        ...config,
        CustomErrorResponses: {
          Quantity: 2,
          Items: [{ ErrorCode: 404, ErrorCachingMinTTL: 7 }, serverError],
        },
      },
    ]);
  });

  it('should keep a response code without a page', async () => {
    // Arrange
    const stored = { ErrorCode: 404, ResponseCode: '200', ErrorCachingMinTTL: 7 };
    mockDistribution(cloudFront, {
      ...config,
      CustomErrorResponses: { Quantity: 1, Items: [stored] },
    });
    const loaded = toErrorResponse(stored);

    // Act
    const { status } = await send('PUT', PATH, { ...loaded, minTtl: 60, loaded });

    // Assert
    expect(status).toBe(204);
    expect(savedConfigs(cloudFront)[0]?.CustomErrorResponses?.Items).toEqual([
      { ...stored, ErrorCachingMinTTL: 60 },
    ]);
  });

  it('should refuse an edit when the page was changed elsewhere', async () => {
    // Arrange
    const loaded = { ...toErrorResponse(notFound!), pagePath: '/old.html' };

    // Act
    const { status } = await send('PUT', PATH, { ...loaded, responseCode: '404', loaded });

    // Assert
    expect(status).toBe(409);
  });

  it('should delete one and keep the other', async () => {
    // Act
    const { status } = await send('DELETE', `${PATH}/404`);

    // Assert
    expect(status).toBe(204);
    expect(savedConfigs(cloudFront)[0]?.CustomErrorResponses).toEqual({
      Quantity: 1,
      Items: [serverError],
    });
  });
});
