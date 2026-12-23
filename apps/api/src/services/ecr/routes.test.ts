import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EcrService } from './ecr-service.js';
import { createEcrRoutes } from './routes.js';
import { ociImageArchive } from './test-archives.js';

const REPOSITORY = { name: 'team/app', arn: 'arn', uri: '127.0.0.1:9297/team/app' };
const IMAGE = { digest: `sha256:${'a'.repeat(64)}`, tags: ['latest'] };

function createStubService() {
  return {
    getRegistry: vi.fn(() => ({ host: '127.0.0.1:9297' })),
    listRepositories: vi.fn(async () => [REPOSITORY]),
    getRepository: vi.fn(async () => REPOSITORY),
    createRepository: vi.fn(async () => REPOSITORY),
    updateRepository: vi.fn(async () => undefined),
    deleteRepository: vi.fn(async () => undefined),
    listImages: vi.fn(async () => [IMAGE]),
    getImage: vi.fn(async () => ({ ...IMAGE, manifest: '{}' })),
    deleteImages: vi.fn(async () => ({ deleted: [IMAGE.digest], failures: [] })),
    importImage: vi.fn(async () => ({ image: IMAGE, created: true })),
    getPolicy: vi.fn(async () => null),
    setPolicy: vi.fn(async () => undefined),
    deletePolicy: vi.fn(async () => undefined),
    getTags: vi.fn(async () => ({ env: 'dev' })),
    setTags: vi.fn(async () => undefined),
    getPullCounts: vi.fn(async () => []),
  };
}

let service: ReturnType<typeof createStubService>;
let routes: ReturnType<typeof createEcrRoutes>;

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

beforeEach(() => {
  service = createStubService();
  routes = createEcrRoutes(service as unknown as EcrService);
});

describe('ECR routes', () => {
  describe('POST /repositories', () => {
    it('should create a repository with the defaults and answer 201', async () => {
      // Act
      const response = await routes.request(
        '/repositories',
        json('POST', { name: 'team/app', tagMutability: 'MUTABLE' }),
      );

      // Assert
      expect(response.status).toBe(201);
      expect(await response.json()).toEqual({ repository: REPOSITORY });
      expect(service.createRepository).toHaveBeenCalledWith({
        name: 'team/app',
        tagMutability: 'MUTABLE',
        exclusionFilters: [],
        encryptionType: 'AES256',
        scanOnPush: false,
      });
    });

    it('should take a KMS key only with KMS encryption', async () => {
      // Arrange
      const body = { name: 'team/app', tagMutability: 'MUTABLE', kmsKey: 'alias/images' };

      // Act
      const withKms = await routes.request(
        '/repositories',
        json('POST', { ...body, encryptionType: 'KMS' }),
      );
      const withoutKms = await routes.request('/repositories', json('POST', body));

      // Assert
      expect(withKms.status).toBe(201);
      expect(withoutKms.status).toBe(400);
      expect(service.createRepository).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['Team/App', 'uppercase letters'],
      ['a', 'one character'],
      ['app-', 'a trailing dash'],
      ['/app', 'a leading slash'],
    ])('should refuse the name %s (%s)', async (name) => {
      // Act
      const response = await routes.request(
        '/repositories',
        json('POST', { name, tagMutability: 'MUTABLE' }),
      );

      // Assert
      expect(response.status).toBe(400);
      expect(service.createRepository).not.toHaveBeenCalled();
    });

    it('should refuse an exclusion filter with three wildcards', async () => {
      // Act
      const response = await routes.request(
        '/repositories',
        json('POST', { name: 'app', tagMutability: 'IMMUTABLE', exclusionFilters: ['*a*b*'] }),
      );

      // Assert
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'exclusionFilters.0: A filter has at most 2 wildcards',
        },
      });
    });
  });

  it('should address a namespaced repository by its URL-encoded name', async () => {
    // Act
    const response = await routes.request(`/repositories/${encodeURIComponent('team/app')}`);

    // Assert
    expect(response.status).toBe(200);
    expect(service.getRepository).toHaveBeenCalledWith('team/app');
  });

  it('should change the tag mutability and answer 204', async () => {
    // Act
    const response = await routes.request(
      '/repositories/app',
      json('PATCH', { tagMutability: 'IMMUTABLE', exclusionFilters: ['latest'] }),
    );

    // Assert
    expect(response.status).toBe(204);
    expect(service.updateRepository).toHaveBeenCalledWith('app', {
      tagMutability: 'IMMUTABLE',
      exclusionFilters: ['latest'],
    });
  });

  it('should refuse a batch delete with something other than digests', async () => {
    // Act
    const response = await routes.request(
      '/repositories/app/images/batch-delete',
      json('POST', { digests: ['latest'] }),
    );

    // Assert
    expect(response.status).toBe(400);
    expect(service.deleteImages).not.toHaveBeenCalled();
  });

  it('should refuse a policy that is not a JSON object', async () => {
    // Act
    const response = await routes.request(
      '/repositories/app/policy',
      json('PUT', { policy: '["not", "an object"]', loaded: null }),
    );

    // Assert
    expect(response.status).toBe(400);
  });

  it('should pass on what the page loaded for a policy that is saved or deleted', async () => {
    // Arrange
    const path = '/repositories/app/policy';
    // ECR stores a policy with more spaces than it was sent with
    const loaded = JSON.stringify({ Sid: 'x'.repeat(10240) });

    // Act
    const saved = await routes.request(path, json('PUT', { policy: '{}', loaded }));
    const deleted = await routes.request(path, json('DELETE', { loaded }));
    const unknown = await routes.request(path, json('DELETE', {}));

    // Assert
    expect([saved.status, deleted.status, unknown.status]).toEqual([204, 204, 400]);
    expect(service.setPolicy).toHaveBeenCalledWith('app', '{}', loaded);
    expect(service.deletePolicy).toHaveBeenCalledTimes(1);
    expect(service.deletePolicy).toHaveBeenCalledWith('app', loaded);
  });

  describe('POST /repositories/:name/images/import', () => {
    it('should import a docker save archive with the given tag and answer 201', async () => {
      // Arrange
      const { archive } = ociImageArchive();

      // Act
      const response = await routes.request('/repositories/app/images/import?tag=v1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-tar' },
        body: archive,
      });

      // Assert
      expect(response.status).toBe(201);
      expect(await response.json()).toEqual({ image: IMAGE });
      expect(service.importImage).toHaveBeenCalledWith('app', 'v1', expect.any(String));
    });

    it('should answer 200 when the repository already held the image', async () => {
      // Arrange
      service.importImage.mockResolvedValueOnce({ image: IMAGE, created: false });

      // Act
      const response = await routes.request('/repositories/app/images/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: ociImageArchive().archive,
      });

      // Assert
      expect(response.status).toBe(200);
    });

    it('should refuse a body sent as a form, which any web page could send', async () => {
      // Act
      const response = await routes.request('/repositories/app/images/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'a=b',
      });

      // Assert
      expect(response.status).toBe(415);
      expect(service.getRepository).not.toHaveBeenCalled();
      expect(service.importImage).not.toHaveBeenCalled();
    });

    it('should refuse an invalid tag', async () => {
      // Act
      const response = await routes.request('/repositories/app/images/import?tag=-bad', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-tar' },
        body: ociImageArchive().archive,
      });

      // Assert
      expect(response.status).toBe(400);
    });

    it('should check the repository before it reads the upload', async () => {
      // Arrange
      service.getRepository.mockRejectedValueOnce(
        Object.assign(new Error('missing'), {
          name: 'RepositoryNotFoundException',
          $metadata: { httpStatusCode: 400 },
        }),
      );

      // Act
      const response = await routes.request('/repositories/missing/images/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-tar' },
        body: ociImageArchive().archive,
      });

      // Assert
      expect(response.status).toBe(500);
      expect(service.importImage).not.toHaveBeenCalled();
    });
  });

  it('should refuse a pull counts window with too many points', async () => {
    // Act
    const response = await routes.request(
      '/repositories/app/pull-counts?startTime=0&endTime=604800000&period=60',
    );

    // Assert
    expect(response.status).toBe(400);
  });
});
