import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LookupsService } from './lookups-service.js';
import { createSecretsManagerRoutes } from './routes.js';
import type { SecretsManagerService } from './secretsmanager-service.js';

const LAMBDA_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:lc-rotate';

function createStubService() {
  return {
    listSecrets: vi.fn(async () => []),
    countSecrets: vi.fn(async () => 0),
    createSecret: vi.fn(async () => ({ arn: 'arn', name: 'app/db', versionId: 'v1' })),
    getSecret: vi.fn(async () => ({ name: 'app/db' })),
    updateSecret: vi.fn(async () => undefined),
    deleteSecret: vi.fn(async () => ({ deletionDate: '2026-12-21T08:00:00.000Z' })),
    restoreSecret: vi.fn(async () => undefined),
    getSecretValue: vi.fn(async () => ({ versionId: 'v1', secretString: 's' })),
    putSecretValue: vi.fn(async () => undefined),
    listVersions: vi.fn(async () => []),
    getPolicy: vi.fn(async () => null),
    putPolicy: vi.fn(async () => undefined),
    deletePolicy: vi.fn(async () => undefined),
    validatePolicy: vi.fn(async () => ({ valid: true, errors: [] })),
    getRotationSettings: vi.fn(async () => ({ enabled: false, strategy: null })),
    configureRotation: vi.fn(async () => undefined),
    rotateImmediately: vi.fn(async () => undefined),
    cancelRotation: vi.fn(async () => undefined),
    addReplicas: vi.fn(async () => undefined),
    removeReplicas: vi.fn(async () => undefined),
    setTags: vi.fn(async () => undefined),
  };
}

function createStubLookups() {
  return {
    listEncryptionKeys: vi.fn(async () => []),
    listDatabases: vi.fn(async () => []),
  };
}

let service: ReturnType<typeof createStubService>;
let lookups: ReturnType<typeof createStubLookups>;
let routes: ReturnType<typeof createSecretsManagerRoutes>;

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

beforeEach(() => {
  service = createStubService();
  lookups = createStubLookups();
  routes = createSecretsManagerRoutes(
    service as unknown as SecretsManagerService,
    lookups as unknown as LookupsService,
  );
});

describe('Secrets Manager routes', () => {
  describe('GET /secrets', () => {
    it('should leave out secrets scheduled for deletion by default', async () => {
      // Act
      const response = await routes.request('/secrets');

      // Assert
      expect(response.status).toBe(200);
      expect(service.listSecrets).toHaveBeenCalledWith(false);
    });

    it('should include them when asked', async () => {
      // Act
      await routes.request('/secrets?includePlannedDeletion=true');

      // Assert
      expect(service.listSecrets).toHaveBeenCalledWith(true);
    });
  });

  describe('POST /secrets', () => {
    it('should store a secret and answer 201', async () => {
      // Act
      const response = await routes.request(
        '/secrets',
        json('POST', { name: 'app/db+1=.@_-', secretString: '{"a":"b"}', tags: { team: 'lc' } }),
      );

      // Assert
      expect(response.status).toBe(201);
      expect(await response.json()).toEqual({
        secret: { arn: 'arn', name: 'app/db', versionId: 'v1' },
      });
      expect(service.createSecret).toHaveBeenCalledWith({
        name: 'app/db+1=.@_-',
        secretString: '{"a":"b"}',
        tags: { team: 'lc' },
      });
    });

    it.each(['bad#name', 'rds!db-1', '', 'a'.repeat(513)])(
      'should refuse the name "%s"',
      async (name) => {
        // Act
        const response = await routes.request(
          '/secrets',
          json('POST', { name, secretString: 'x' }),
        );

        // Assert
        expect(response.status).toBe(400);
        expect(service.createSecret).not.toHaveBeenCalled();
      },
    );

    it('should refuse reserved aws: tag keys', async () => {
      // Act
      const response = await routes.request(
        '/secrets',
        json('POST', { name: 'app', secretString: 'x', tags: { 'aws:team': 'lc' } }),
      );

      // Assert
      expect(response.status).toBe(400);
    });

    it('should refuse reserved tag keys in any letter case', async () => {
      // Act
      const response = await routes.request(
        '/secrets',
        json('POST', { name: 'app', secretString: 'x', tags: { 'AWS:team': 'lc' } }),
      );

      // Assert
      expect(response.status).toBe(400);
    });

    it('should refuse a replica Region that is not a Region code', async () => {
      // Act
      const response = await routes.request(
        '/secrets',
        json('POST', { name: 'app', secretString: 'x', replicaRegions: [{ region: 'nowhere' }] }),
      );

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('a secret addressed by an encoded name', () => {
    it('should decode slashes and other characters in the id', async () => {
      // Act
      await routes.request(`/secrets/${encodeURIComponent('team/app+x=y@z')}`);

      // Assert
      expect(service.getSecret).toHaveBeenCalledWith('team/app+x=y@z');
    });
  });

  describe('PATCH /secrets/:id', () => {
    it('should refuse a body with nothing to change', async () => {
      // Act
      const response = await routes.request('/secrets/app', json('PATCH', {}));

      // Assert
      expect(response.status).toBe(400);
    });

    it('should clear the description with an empty string', async () => {
      // Act
      const response = await routes.request('/secrets/app', json('PATCH', { description: '' }));

      // Assert
      expect(response.status).toBe(204);
      expect(service.updateSecret).toHaveBeenCalledWith('app', { description: '' });
    });
  });

  describe('DELETE /secrets/:id', () => {
    it('should schedule deletion and answer the deletion date', async () => {
      // Act
      const response = await routes.request('/secrets/app?recoveryWindowInDays=7', {
        method: 'DELETE',
      });

      // Assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        deletion: { deletionDate: '2026-12-21T08:00:00.000Z' },
      });
      expect(service.deleteSecret).toHaveBeenCalledWith('app', {
        force: false,
        recoveryWindowInDays: 7,
      });
    });

    it('should force deletion when asked', async () => {
      // Act
      await routes.request('/secrets/app?force=true', { method: 'DELETE' });

      // Assert
      expect(service.deleteSecret).toHaveBeenCalledWith('app', { force: true });
    });

    it.each(['recoveryWindowInDays=6', 'recoveryWindowInDays=31', '', 'force=false'])(
      'should refuse "%s"',
      async (query) => {
        // Act
        const response = await routes.request(`/secrets/app?${query}`, { method: 'DELETE' });

        // Assert
        expect(response.status).toBe(400);
        expect(service.deleteSecret).not.toHaveBeenCalled();
      },
    );
  });

  describe('GET /secrets/:id/value', () => {
    it('should answer the value with Cache-Control no-store', async () => {
      // Act
      const response = await routes.request('/secrets/app/value?versionId=v1');

      // Assert
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(service.getSecretValue).toHaveBeenCalledWith('app', 'v1');
    });
  });

  describe('POST /policy/validate', () => {
    it('should validate a policy for a secret', async () => {
      // Act
      const response = await routes.request(
        '/policy/validate',
        json('POST', { policy: '{}', secretId: 'app' }),
      );

      // Assert
      expect(await response.json()).toEqual({ validation: { valid: true, errors: [] } });
      expect(service.validatePolicy).toHaveBeenCalledWith('{}', 'app');
    });
  });

  describe('GET /secrets/:id/rotation', () => {
    it('should answer the rotation settings', async () => {
      // Act
      const response = await routes.request('/secrets/app%2Fdb/rotation');

      // Assert
      expect(await response.json()).toEqual({ rotation: { enabled: false, strategy: null } });
      expect(service.getRotationSettings).toHaveBeenCalledWith('app/db');
    });
  });

  describe('PUT /secrets/:id/rotation', () => {
    it('should pass on the rotation strategy with the version of the value', async () => {
      // Arrange
      const strategy = { adminSecretArn: null, loaded: { versionId: 'v1' } };

      // Act
      const response = await routes.request(
        '/secrets/app/rotation',
        json('PUT', { rotateImmediately: false, strategy }),
      );

      // Assert
      expect(response.status).toBe(204);
      expect(service.configureRotation).toHaveBeenCalledWith('app', {
        rotateImmediately: false,
        strategy,
      });
    });

    it('should configure rotation, rotating immediately by default', async () => {
      // Act
      const response = await routes.request(
        '/secrets/app/rotation',
        json('PUT', { lambdaArn: LAMBDA_ARN, rules: { automaticallyAfterDays: 30 } }),
      );

      // Assert
      expect(response.status).toBe(204);
      expect(service.configureRotation).toHaveBeenCalledWith('app', {
        lambdaArn: LAMBDA_ARN,
        rules: { automaticallyAfterDays: 30 },
        rotateImmediately: true,
      });
    });

    it.each([
      { rules: {} },
      { rules: { automaticallyAfterDays: 1, scheduleExpression: 'rate(4 hours)' } },
      { rules: { scheduleExpression: 'rate(4 hours)', duration: '25h' } },
      { rules: { automaticallyAfterDays: 0 } },
    ])('should refuse the rules %j', async ({ rules }) => {
      // Act
      const response = await routes.request(
        '/secrets/app/rotation',
        json('PUT', { lambdaArn: LAMBDA_ARN, rules }),
      );

      // Assert
      expect(response.status).toBe(400);
    });

    it('should refuse something that is not a Lambda ARN', async () => {
      // Act
      const response = await routes.request(
        '/secrets/app/rotation',
        json('PUT', { lambdaArn: 'lc-rotate', rules: { automaticallyAfterDays: 30 } }),
      );

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('replicas', () => {
    it('should add and remove replica Regions', async () => {
      // Act
      await routes.request(
        '/secrets/app/replicas',
        json('POST', { regions: [{ region: 'eu-west-1' }] }),
      );
      await routes.request(
        '/secrets/app/replicas/remove',
        json('POST', { regions: ['eu-west-1'] }),
      );

      // Assert
      expect(service.addReplicas).toHaveBeenCalledWith('app', [{ region: 'eu-west-1' }]);
      expect(service.removeReplicas).toHaveBeenCalledWith('app', ['eu-west-1']);
    });
  });

  describe('GET /databases', () => {
    it('should list the databases of a type', async () => {
      // Act
      const response = await routes.request('/databases?type=docdb');

      // Assert
      expect(response.status).toBe(200);
      expect(lookups.listDatabases).toHaveBeenCalledWith('docdb');
    });

    it('should refuse an unknown type', async () => {
      // Act
      const response = await routes.request('/databases?type=redshift');

      // Assert
      expect(response.status).toBe(400);
    });
  });
});
