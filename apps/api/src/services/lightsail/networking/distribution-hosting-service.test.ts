import {
  GetDistributionsCommand,
  LightsailClient,
  type LightsailDistribution,
  UpdateDistributionCommand,
} from '@aws-sdk/client-lightsail';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestLightsailContext, withApiErrors } from '../lightsail-test-context.js';
import { createNetworkingRoutes } from './routes.js';

const DISTRIBUTION = '/distributions/lc-ls-net-cdn';
const lightsailMock = mockClient(LightsailClient);
const routes = () => withApiErrors(createNetworkingRoutes(createTestLightsailContext()));

const notFoundPage = {
  errorCode: 404,
  errorCachingMinTTL: 60,
  responsePagePath: '/404.html',
  responseCode: '404',
};
const serverError = { errorCode: 500, errorCachingMinTTL: 10 };

function mockStored(stored: Partial<LightsailDistribution>): void {
  lightsailMock
    .on(GetDistributionsCommand)
    .resolves({ distributions: [{ name: 'lc-ls-net-cdn', ...stored }] });
  lightsailMock.on(UpdateDistributionCommand).resolves({});
}

function sentUpdates() {
  return lightsailMock.commandCalls(UpdateDistributionCommand).map((call) => call.args[0].input);
}

beforeEach(() => {
  lightsailMock.reset();
});

describe('private origin access', () => {
  const bucketOrigin = {
    name: 'lc-ls-net-assets',
    resourceType: 'Bucket',
    regionName: 'us-east-1',
    responseTimeout: 45,
    isPrivateOriginAccessEnabled: false,
  } as const;

  it('should send the switch with the stored origin', async () => {
    // Arrange
    mockStored({ origin: bucketOrigin });

    // Act
    const response = await callRoute(routes(), `${DISTRIBUTION}/private-origin-access`, 'PUT', {
      isEnabled: true,
      loaded: { originName: 'lc-ls-net-assets' },
    });

    // Assert
    expect(response.status).toBe(204);
    expect(sentUpdates()).toEqual([
      {
        distributionName: 'lc-ls-net-cdn',
        origin: { name: 'lc-ls-net-assets', regionName: 'us-east-1', responseTimeout: 45 },
        enablePrivateOriginAccess: true,
      },
    ]);
  });

  it.each([
    ['another bucket is the origin now', { ...bucketOrigin, name: 'other' }, 409],
    ['the origin is an instance', { ...bucketOrigin, resourceType: 'Instance' as const }, 400],
  ])('should refuse the change when %s', async (_label, origin, status) => {
    // Arrange
    mockStored({ origin });

    // Act
    const response = await callRoute(routes(), `${DISTRIBUTION}/private-origin-access`, 'PUT', {
      isEnabled: true,
      loaded: { originName: 'lc-ls-net-assets' },
    });

    // Assert
    expect(response.status).toBe(status);
    expect(sentUpdates()).toHaveLength(0);
  });
});

describe('custom error responses', () => {
  const newEntry = { errorCode: 403, minimumTtl: 0 };

  it('should add an entry and keep those that were added elsewhere', async () => {
    // Arrange
    mockStored({ customErrorResponses: [notFoundPage, serverError] });

    // Act
    const response = await callRoute(routes(), `${DISTRIBUTION}/error-responses/403`, 'PUT', {
      errorResponse: newEntry,
      loaded: null,
    });

    // Assert
    expect(response.status).toBe(204);
    expect(sentUpdates()[0]?.customErrorResponses).toEqual([
      notFoundPage,
      serverError,
      { errorCode: 403, errorCachingMinTTL: 0 },
    ]);
  });

  it('should replace an entry in its place, also with another error code', async () => {
    // Arrange
    mockStored({ customErrorResponses: [notFoundPage, serverError] });

    // Act
    const response = await callRoute(routes(), `${DISTRIBUTION}/error-responses/404`, 'PUT', {
      errorResponse: newEntry,
      loaded: {
        errorCode: 404,
        minimumTtl: 60,
        responsePagePath: '/404.html',
        responseCode: '404',
      },
    });

    // Assert
    expect(response.status).toBe(204);
    expect(sentUpdates()[0]?.customErrorResponses).toEqual([
      { errorCode: 403, errorCachingMinTTL: 0 },
      serverError,
    ]);
  });

  it.each([
    ['an entry that was added elsewhere', 404, { ...newEntry, errorCode: 404 }, null],
    [
      'an entry that was changed elsewhere',
      404,
      { ...newEntry, errorCode: 404 },
      { errorCode: 404, minimumTtl: 10, responsePagePath: null, responseCode: null },
    ],
    [
      'an error code that another entry has',
      500,
      { ...newEntry, errorCode: 404 },
      { errorCode: 500, minimumTtl: 10, responsePagePath: null, responseCode: null },
    ],
  ])('should not write over %s', async (_label, code, errorResponse, loaded) => {
    // Arrange
    mockStored({ customErrorResponses: [notFoundPage, serverError] });

    // Act
    const response = await callRoute(routes(), `${DISTRIBUTION}/error-responses/${code}`, 'PUT', {
      errorResponse,
      loaded,
    });

    // Assert
    expect(response.status).toBe(409);
    expect(sentUpdates()).toHaveLength(0);
  });

  it.each([
    ['a path without a slash', { responsePagePath: '404.html', responseCode: '404' }],
    ['a path with a space', { responsePagePath: '/not found.html', responseCode: '404' }],
    ['a page without a response code', { responsePagePath: '/404.html' }],
    ['a code that is no error', { errorCode: 200 }],
    ['a TTL above one year', { minimumTtl: 31_536_001 }],
  ])('should refuse %s', async (_label, overrides) => {
    // Act
    const response = await callRoute(routes(), `${DISTRIBUTION}/error-responses/404`, 'PUT', {
      errorResponse: { ...newEntry, ...overrides },
    });

    // Assert
    expect(response.status).toBe(400);
  });

  it('should delete one entry and keep the others', async () => {
    // Arrange
    mockStored({ customErrorResponses: [notFoundPage, serverError] });

    // Act
    const response = await callRoute(routes(), `${DISTRIBUTION}/error-responses/404`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(sentUpdates()[0]?.customErrorResponses).toEqual([serverError]);
  });
});
