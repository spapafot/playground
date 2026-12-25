import { describe, expect, it, vi } from 'vitest';
import { createQueryDefinitionsRoutes } from './query-definitions-routes.js';
import type { QueryDefinitionsService } from './query-definitions-service.js';

const QUERY_ID = '00000000-0000-4000-8000-000000000002';

function createApp() {
  const service = {
    listSavedQueries: vi.fn().mockResolvedValue([{ id: QUERY_ID, name: 'errors' }]),
    createSavedQuery: vi.fn().mockResolvedValue({ id: QUERY_ID, name: 'errors' }),
    updateSavedQuery: vi.fn().mockResolvedValue(undefined),
    deleteSavedQuery: vi.fn().mockResolvedValue(undefined),
  };
  return {
    service,
    routes: createQueryDefinitionsRoutes(service as unknown as QueryDefinitionsService),
  };
}

function send(
  routes: ReturnType<typeof createQueryDefinitionsRoutes>,
  path: string,
  method: string,
  body?: unknown,
) {
  return routes.request(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe('saved query routes', () => {
  it('should list saved queries under a plural key', async () => {
    // Arrange
    const { routes } = createApp();

    // Act
    const response = await send(routes, '/query-definitions', 'GET');

    // Assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      queryDefinitions: [{ id: QUERY_ID, name: 'errors' }],
    });
  });

  it('should create a saved query with trimmed text and no log groups by default', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await send(routes, '/query-definitions', 'POST', {
      name: ' team/errors ',
      queryString: ' fields @message ',
    });

    // Assert
    expect(response.status).toBe(201);
    expect(service.createSavedQuery).toHaveBeenCalledWith({
      name: 'team/errors',
      queryString: 'fields @message',
      logGroupNames: [],
    });
  });

  it('should update and delete by ID', async () => {
    // Arrange
    const { routes, service } = createApp();
    const body = { name: 'errors', queryString: 'fields @message', logGroupNames: ['orders'] };

    // Act
    const loaded = { ...body, name: 'warnings' };
    const updated = await send(routes, `/query-definitions/${QUERY_ID}`, 'PUT', {
      ...body,
      loaded,
    });
    const deleted = await send(routes, `/query-definitions/${QUERY_ID}`, 'DELETE');

    // Assert
    expect([updated.status, deleted.status]).toEqual([204, 204]);
    expect(service.updateSavedQuery).toHaveBeenCalledWith(QUERY_ID, body, loaded);
    expect(service.deleteSavedQuery).toHaveBeenCalledWith(QUERY_ID);
  });

  it.each([
    ['an empty name', { name: ' ', queryString: 'fields @message' }],
    ['an empty query', { name: 'errors', queryString: '' }],
    ['a name over 255 characters', { name: 'a'.repeat(256), queryString: 'fields @message' }],
    ['an invalid log group name', { name: 'e', queryString: 'q', logGroupNames: ['bad name'] }],
  ])('should reject %s', async (_case, body) => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await send(routes, '/query-definitions', 'POST', body);

    // Assert
    expect(response.status).toBe(400);
    expect(service.createSavedQuery).not.toHaveBeenCalled();
  });
});
