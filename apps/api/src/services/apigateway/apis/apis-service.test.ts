import { describe, expect, it, vi } from 'vitest';
import type { HttpApiSummary } from '../http-apis/http-api-mappers.js';
import type { HttpApiService } from '../http-apis/http-api-service.js';
import type { RestApiSummary } from '../rest-apis/rest-api-mappers.js';
import type { RestApiService } from '../rest-apis/rest-api-service.js';
import { createApigatewayService } from './apis-service.js';

const httpApi: HttpApiSummary = {
  id: 'h1',
  name: 'orders',
  description: null,
  protocol: 'HTTP',
  createdDate: '2026-11-14T10:00:00.000Z',
  apiEndpoint: 'https://127.0.0.1:9297/_aws/execute-api/h1',
};

const restApi: RestApiSummary = {
  id: 'r1',
  name: 'billing',
  description: 'Invoices',
  createdDate: '2026-11-14T11:00:00.000Z',
  endpointType: 'EDGE',
  securityPolicy: 'TLS_1_2',
  apiStatus: 'AVAILABLE',
};

function createService(httpApis: HttpApiSummary[], restApis: RestApiSummary[]) {
  const httpService = { listHttpApis: vi.fn().mockResolvedValue(httpApis) };
  const restService = { listRestApis: vi.fn().mockResolvedValue(restApis) };
  return createApigatewayService(
    httpService as unknown as HttpApiService,
    restService as unknown as RestApiService,
  );
}

describe('listApis', () => {
  it('should merge HTTP and REST APIs into one list sorted by name', async () => {
    // Arrange
    const service = createService([httpApi], [restApi]);

    // Act
    const apis = await service.listApis();

    // Assert
    expect(apis).toEqual([
      {
        id: 'r1',
        name: 'billing',
        description: 'Invoices',
        protocol: 'REST',
        endpointType: 'EDGE',
        createdDate: '2026-11-14T11:00:00.000Z',
        securityPolicy: 'TLS_1_2',
        apiStatus: 'AVAILABLE',
      },
      {
        id: 'h1',
        name: 'orders',
        description: null,
        protocol: 'HTTP',
        endpointType: 'REGIONAL',
        createdDate: '2026-11-14T10:00:00.000Z',
        securityPolicy: null,
        apiStatus: null,
      },
    ]);
  });

  it('should keep the WebSocket protocol of a WebSocket API', async () => {
    // Arrange
    const service = createService([{ ...httpApi, protocol: 'WEBSOCKET' }], []);

    // Act
    const [api] = await service.listApis();

    // Assert
    expect(api?.protocol).toBe('WEBSOCKET');
  });
});

describe('countApis', () => {
  it('should count HTTP and REST APIs together', async () => {
    // Arrange
    const service = createService([httpApi, { ...httpApi, id: 'h2' }], [restApi]);

    // Act
    const count = await service.countApis();

    // Assert
    expect(count).toBe(3);
  });
});
