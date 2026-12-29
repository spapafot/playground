import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSsmRoutes } from './routes.js';
import type { SettingsService } from './settings-service.js';
import type { SsmService } from './ssm-service.js';

const NAME = '/app/prod/api.key';
const NAME_PATH = `/parameters/${encodeURIComponent(NAME)}`;
const MAX_VALUE_LENGTH = 8192;

function createStubService() {
  return {
    listParameters: vi.fn(async () => []),
    countParameters: vi.fn(async () => 0),
    listPublicParameters: vi.fn(async () => []),
    getParameter: vi.fn(async () => ({ name: NAME, value: null })),
    getDecryptedValue: vi.fn(async () => ({ value: 'plain', version: 1 })),
    getHistory: vi.fn(async () => []),
    createParameter: vi.fn(async () => ({ name: NAME, version: 1, tier: 'Standard' })),
    updateParameter: vi.fn(async () => ({ name: NAME, version: 2, tier: 'Standard' })),
    deleteParameters: vi.fn(async () => ({
      deletedNames: [NAME],
      missingNames: [],
      failure: null,
    })),
    setLabels: vi.fn(async () => undefined),
    getTags: vi.fn(async () => ({})),
    setTags: vi.fn(async () => undefined),
  };
}

const LOADED = { version: 1, lastModifiedDate: '2026-01-02T10:00:00.000Z' };

function createStubSettings() {
  return {
    getSettings: vi.fn(async () => ({ defaultTier: 'Standard', highThroughput: false })),
    updateSettings: vi.fn(async () => undefined),
  };
}

let service: ReturnType<typeof createStubService>;
let settings: ReturnType<typeof createStubSettings>;
let routes: ReturnType<typeof createSsmRoutes>;

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

beforeEach(() => {
  service = createStubService();
  settings = createStubSettings();
  routes = createSsmRoutes(
    service as unknown as SsmService,
    settings as unknown as SettingsService,
  );
});

describe('Parameter Store routes', () => {
  describe('GET /parameters', () => {
    it('should list without a filter', async () => {
      const response = await routes.request('/parameters');

      expect(response.status).toBe(200);
      expect(service.listParameters).toHaveBeenCalledWith([]);
    });

    it('should pass the filters on', async () => {
      const filters = [{ key: 'Path', option: 'Recursive', values: ['/app'] }, { key: 'tag:team' }];

      await routes.request(`/parameters?filters=${encodeURIComponent(JSON.stringify(filters))}`);

      expect(service.listParameters).toHaveBeenCalledWith(filters);
    });

    it.each(['{', '[{"key":"Label","values":["a"]}]', '[{"key":"Name","values":[]}]'])(
      'should refuse the filters %s',
      async (filters) => {
        const response = await routes.request(`/parameters?filters=${encodeURIComponent(filters)}`);

        expect(response.status).toBe(400);
        expect(service.listParameters).not.toHaveBeenCalled();
      },
    );
  });

  describe('POST /parameters', () => {
    const input = { name: NAME, type: 'String', value: 'v' };

    it('should create and answer 201', async () => {
      const response = await routes.request('/parameters', json('POST', input));

      expect(response.status).toBe(201);
      expect(service.createParameter).toHaveBeenCalledWith(input);
    });

    it('should keep the attributes of a policy', async () => {
      const policies = [
        { Type: 'Expiration', Version: '1.0', Attributes: { Timestamp: '2027-01-01T00:00:00Z' } },
      ];

      await routes.request('/parameters', json('POST', { ...input, policies }));

      expect(service.createParameter).toHaveBeenCalledWith({ ...input, policies });
    });

    it('should count characters and not UTF-16 units', async () => {
      const longest = '\u{1F600}'.repeat(MAX_VALUE_LENGTH);

      const accepted = await routes.request(
        '/parameters',
        json('POST', { ...input, value: longest }),
      );
      const refused = await routes.request(
        '/parameters',
        json('POST', { ...input, value: `${longest}a` }),
      );

      expect(accepted.status).toBe(201);
      expect(refused.status).toBe(400);
    });

    it.each([
      ['a name with a space', { name: '/app/my key' }],
      ['an unknown type', { type: 'Number' }],
      ['an empty value', { value: '' }],
      ['a reserved tag key', { tags: { 'aws:team': 'web' } }],
    ])('should refuse %s', async (_case, change) => {
      const response = await routes.request('/parameters', json('POST', { ...input, ...change }));

      expect(response.status).toBe(400);
      expect(service.createParameter).not.toHaveBeenCalled();
    });
  });

  describe('one parameter', () => {
    it('should decode a name with several levels and a dot', async () => {
      await routes.request(NAME_PATH);

      expect(service.getParameter).toHaveBeenCalledWith(NAME);
    });

    it('should keep the plain value out of every cache', async () => {
      const response = await routes.request(`${NAME_PATH}/value`);

      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(await response.json()).toEqual({ value: { value: 'plain', version: 1 } });
      expect(service.getDecryptedValue).toHaveBeenCalledWith(NAME, undefined);
    });

    it('should decrypt the version that the page shows', async () => {
      await routes.request(`${NAME_PATH}/value?version=2`);
      const refused = await routes.request(`${NAME_PATH}/value?version=latest`);

      expect(service.getDecryptedValue).toHaveBeenCalledExactlyOnceWith(NAME, 2);
      expect(refused.status).toBe(400);
    });

    it('should refuse an update without a change', async () => {
      const response = await routes.request(NAME_PATH, json('PUT', { loaded: LOADED }));

      expect(response.status).toBe(400);
      expect(service.updateParameter).not.toHaveBeenCalled();
    });

    it('should pass a change and the loaded version on', async () => {
      const change = { description: '', loaded: LOADED };

      const response = await routes.request(NAME_PATH, json('PUT', change));

      expect(response.status).toBe(200);
      expect(service.updateParameter).toHaveBeenCalledWith(NAME, change);
    });
  });

  describe('PUT /parameters/:name/versions/:version/labels', () => {
    it('should set the labels of the version', async () => {
      const change = { labels: ['prod'], loaded: [] };

      const response = await routes.request(`${NAME_PATH}/versions/2/labels`, json('PUT', change));

      expect(response.status).toBe(204);
      expect(service.setLabels).toHaveBeenCalledWith(NAME, 2, change);
    });

    it.each(['1st', 'aws-label', 'SSM-label', 'my label', 'a'.repeat(101)])(
      'should refuse the label %s',
      async (label) => {
        const response = await routes.request(
          `${NAME_PATH}/versions/2/labels`,
          json('PUT', { labels: [label], loaded: [] }),
        );

        expect(response.status).toBe(400);
      },
    );
  });

  it('should delete several parameters at once', async () => {
    const response = await routes.request(
      '/parameters/delete',
      json('POST', { names: [NAME, 'key'] }),
    );

    expect(await response.json()).toEqual({
      deletion: { deletedNames: [NAME], missingNames: [], failure: null },
    });
    expect(service.deleteParameters).toHaveBeenCalledWith([NAME, 'key']);
  });

  it('should list the public parameters of a known service only', async () => {
    const known = await routes.request('/public-parameters?service=ecs');
    const unknown = await routes.request('/public-parameters?service=nope');

    expect(known.status).toBe(200);
    expect(service.listPublicParameters).toHaveBeenCalledWith('ecs');
    expect(unknown.status).toBe(400);
  });

  it('should refuse a settings change without a setting', async () => {
    const response = await routes.request('/settings', json('PUT', {}));

    expect(response.status).toBe(400);
    expect(settings.updateSettings).not.toHaveBeenCalled();
  });
});
