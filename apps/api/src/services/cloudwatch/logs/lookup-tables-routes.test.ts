import { describe, expect, it, vi } from 'vitest';
import { createLookupTableRoutes } from './lookup-tables-routes.js';
import type { LookupTablesService } from './lookup-tables-service.js';

const TABLE_BODY = 'code,label\nc1,one\n';
const lookupTable = { name: 'codes', fields: ['code', 'label'], tableBody: TABLE_BODY };

function createApp() {
  const service = {
    listLookupTables: vi.fn().mockResolvedValue([{ name: 'codes' }]),
    getLookupTable: vi.fn().mockResolvedValue(lookupTable),
    createLookupTable: vi.fn().mockResolvedValue(lookupTable),
    updateLookupTable: vi.fn().mockResolvedValue(lookupTable),
    deleteLookupTable: vi.fn().mockResolvedValue(undefined),
  };
  return { service, routes: createLookupTableRoutes(service as unknown as LookupTablesService) };
}

function send(
  routes: ReturnType<typeof createLookupTableRoutes>,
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

describe('lookup table routes', () => {
  it('should list tables under a plural key and read one under a singular key', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const listed = await send(routes, '/lookup-tables', 'GET');
    const read = await send(routes, '/lookup-tables/codes', 'GET');

    // Assert
    expect(await listed.json()).toEqual({ lookupTables: [{ name: 'codes' }] });
    expect(await read.json()).toEqual({ lookupTable });
    expect(service.getLookupTable).toHaveBeenCalledWith('codes');
  });

  it('should create a table with an empty description by default', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await send(routes, '/lookup-tables', 'POST', {
      name: 'codes',
      tableBody: TABLE_BODY,
    });

    // Assert
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ lookupTable });
    expect(service.createLookupTable).toHaveBeenCalledWith('codes', {
      description: '',
      tableBody: TABLE_BODY,
    });
  });

  it('should replace a table and delete one by name', async () => {
    // Arrange
    const { routes, service } = createApp();
    const body = { description: 'Codes', tableBody: TABLE_BODY };

    // Act
    const loaded = { description: '', tableBody: 'code' };
    const updated = await send(routes, '/lookup-tables/codes', 'PUT', { ...body, loaded });
    const deleted = await send(routes, '/lookup-tables/codes', 'DELETE');

    // Assert
    expect([updated.status, deleted.status]).toEqual([200, 204]);
    expect(service.updateLookupTable).toHaveBeenCalledWith('codes', body, loaded);
    expect(service.deleteLookupTable).toHaveBeenCalledWith('codes');
  });

  it.each([
    ['a name with a hyphen', { name: 'error-codes', tableBody: TABLE_BODY }],
    ['a name over 256 characters', { name: 'a'.repeat(257), tableBody: TABLE_BODY }],
    ['empty CSV content', { name: 'codes', tableBody: ' \n ' }],
    [
      'a description over 1,024 characters',
      { name: 'c', tableBody: 'a', description: 'd'.repeat(1025) },
    ],
  ])('should reject %s', async (_case, body) => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await send(routes, '/lookup-tables', 'POST', body);

    // Assert
    expect(response.status).toBe(400);
    expect(service.createLookupTable).not.toHaveBeenCalled();
  });
});
