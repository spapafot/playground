import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { KmsService } from './kms-service.js';
import { createKmsRoutes } from './routes.js';

const KEY_ID = '1234abcd-12ab-34cd-56ef-1234567890ab';
const KEY = { keyId: KEY_ID, aliases: ['orders'], keyManager: 'CUSTOMER' };
const POLICY = '{"Version":"2012-10-17","Statement":[]}';

function createStubService() {
  return {
    listKeys: vi.fn(async () => [KEY]),
    countCustomerManagedKeys: vi.fn(async () => 1),
    getKey: vi.fn(async () => ({ ...KEY, lastUsed: null })),
    createKey: vi.fn(async () => KEY),
    updateDescription: vi.fn(async () => undefined),
    getPublicKey: vi.fn(async () => ({ pem: 'PEM', keySpec: 'RSA_2048', keyUsage: 'SIGN_VERIFY' })),
    getPolicy: vi.fn(async () => POLICY),
    putPolicy: vi.fn(async () => undefined),
    getTags: vi.fn(async () => ({ team: 'a' })),
    putTags: vi.fn(async () => undefined),
    getRotation: vi.fn(async () => ({ enabled: false, rotations: [] })),
    putRotation: vi.fn(async () => undefined),
    rotateNow: vi.fn(async () => undefined),
    enableKey: vi.fn(async () => undefined),
    disableKey: vi.fn(async () => undefined),
    scheduleDeletion: vi.fn(async () => ({ deletionDate: '2026-12-21', pendingWindowInDays: 30 })),
    cancelDeletion: vi.fn(async () => undefined),
    listKeyAliases: vi.fn(async () => [{ name: 'orders', arn: 'arn', creationDate: null }]),
    createAlias: vi.fn(async () => ({ name: 'orders', arn: 'arn', creationDate: null })),
    deleteAlias: vi.fn(async () => undefined),
  };
}

let service: ReturnType<typeof createStubService>;
let routes: ReturnType<typeof createKmsRoutes>;

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

beforeEach(() => {
  service = createStubService();
  routes = createKmsRoutes(service as unknown as KmsService);
});

describe('KMS routes', () => {
  describe('GET /keys', () => {
    it('should list customer managed keys by default', async () => {
      // Act
      const response = await routes.request('/keys');

      // Assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ keys: [KEY] });
      expect(service.listKeys).toHaveBeenCalledWith('CUSTOMER');
    });

    it('should list AWS managed keys for manager=aws', async () => {
      // Act
      await routes.request('/keys?manager=aws');

      // Assert
      expect(service.listKeys).toHaveBeenCalledWith('AWS');
    });

    it('should refuse an unknown manager', async () => {
      // Act
      const response = await routes.request('/keys?manager=other');

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('POST /keys', () => {
    it('should create a key with the defaults and answer 201', async () => {
      // Act
      const response = await routes.request(
        '/keys',
        json('POST', { alias: 'orders', policy: POLICY }),
      );

      // Assert
      expect(response.status).toBe(201);
      expect(await response.json()).toEqual({ key: KEY });
      expect(service.createKey).toHaveBeenCalledWith({
        alias: 'orders',
        description: '',
        tags: {},
        policy: POLICY,
        keySpec: 'SYMMETRIC_DEFAULT',
        keyUsage: 'ENCRYPT_DECRYPT',
        origin: 'AWS_KMS',
      });
    });

    it('should pass an asymmetric key spec with a usage that allows it', async () => {
      // Act
      const response = await routes.request(
        '/keys',
        json('POST', {
          alias: 'orders',
          policy: POLICY,
          keySpec: 'ECC_NIST_P384',
          keyUsage: 'KEY_AGREEMENT',
        }),
      );

      // Assert
      expect(response.status).toBe(201);
      expect(service.createKey).toHaveBeenCalledWith(
        expect.objectContaining({ keySpec: 'ECC_NIST_P384', keyUsage: 'KEY_AGREEMENT' }),
      );
    });

    it.each([
      ['HMAC_256', 'ENCRYPT_DECRYPT', 'AWS_KMS'],
      ['RSA_2048', 'KEY_AGREEMENT', 'AWS_KMS'],
      ['ML_DSA_44', 'SIGN_VERIFY', 'AWS_KMS'],
      ['ML_KEM_768', 'ENCAPSULATE_DECAPSULATE', 'EXTERNAL'],
    ])('should refuse %s for %s with origin %s', async (keySpec, keyUsage, origin) => {
      // Act
      const response = await routes.request(
        '/keys',
        json('POST', { alias: 'orders', policy: POLICY, keySpec, keyUsage, origin }),
      );

      // Assert
      expect(response.status).toBe(400);
      expect(service.createKey).not.toHaveBeenCalled();
    });

    it.each([
      ['', 'an empty alias'],
      ['aws/orders', 'the reserved aws/ prefix'],
      ['alias/orders', 'the alias/ prefix, which the API adds'],
      ['my key', 'a space'],
      ['a'.repeat(251), 'more than 250 characters'],
    ])('should refuse the alias %j (%s)', async (alias) => {
      // Act
      const response = await routes.request('/keys', json('POST', { alias, policy: POLICY }));

      // Assert
      expect(response.status).toBe(400);
      expect(service.createKey).not.toHaveBeenCalled();
    });

    it('should refuse a policy that is not a JSON object', async () => {
      // Act
      const response = await routes.request(
        '/keys',
        json('POST', { alias: 'orders', policy: '{"Version": ' }),
      );

      // Assert
      expect(response.status).toBe(400);
    });

    it('should refuse tag keys that start with aws:', async () => {
      // Act
      const response = await routes.request(
        '/keys',
        json('POST', { alias: 'orders', policy: POLICY, tags: { 'aws:team': 'a' } }),
      );

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('description and public key', () => {
    it('should update the description, empty included', async () => {
      // Act
      const response = await routes.request(
        `/keys/${KEY_ID}/description`,
        json('PUT', { description: '' }),
      );

      // Assert
      expect(response.status).toBe(204);
      expect(service.updateDescription).toHaveBeenCalledWith(KEY_ID, '');
    });

    it('should refuse a description over 8,192 characters', async () => {
      // Act
      const response = await routes.request(
        `/keys/${KEY_ID}/description`,
        json('PUT', { description: 'x'.repeat(8193) }),
      );

      // Assert
      expect(response.status).toBe(400);
    });

    it('should answer the public key under a singular key', async () => {
      // Act
      const response = await routes.request(`/keys/${KEY_ID}/public-key`);

      // Assert
      expect(await response.json()).toEqual({
        publicKey: { pem: 'PEM', keySpec: 'RSA_2048', keyUsage: 'SIGN_VERIFY' },
      });
    });
  });

  describe('key settings', () => {
    it('should answer the key under a singular key', async () => {
      // Act
      const response = await routes.request(`/keys/${KEY_ID}`);

      // Assert
      expect(await response.json()).toEqual({ key: { ...KEY, lastUsed: null } });
    });

    it('should save the policy and answer 204', async () => {
      // Act
      const response = await routes.request(
        `/keys/${KEY_ID}/policy`,
        json('PUT', { policy: POLICY, loaded: '{}' }),
      );

      // Assert
      expect(response.status).toBe(204);
      expect(service.putPolicy).toHaveBeenCalledWith(KEY_ID, POLICY, '{}');
    });

    it('should save the tags and answer 204', async () => {
      // Act
      const response = await routes.request(
        `/keys/${KEY_ID}/tags`,
        json('PUT', { tags: { team: 'b' }, loaded: { team: 'a', 'aws:owner': 'rds' } }),
      );

      // Assert
      expect(response.status).toBe(204);
      expect(service.putTags).toHaveBeenCalledWith(
        KEY_ID,
        { team: 'b' },
        { team: 'a', 'aws:owner': 'rds' },
      );
    });

    it('should default the rotation period to 365 days', async () => {
      // Act
      const response = await routes.request(
        `/keys/${KEY_ID}/rotation`,
        json('PUT', { enabled: true, loaded: { enabled: false, periodInDays: null } }),
      );

      // Assert
      expect(response.status).toBe(204);
      expect(service.putRotation).toHaveBeenCalledWith(
        KEY_ID,
        { enabled: true, periodInDays: 365 },
        { enabled: false, periodInDays: null },
      );
    });

    it.each([89, 2561, 100.5])('should refuse the rotation period %d', async (periodInDays) => {
      // Act
      const response = await routes.request(
        `/keys/${KEY_ID}/rotation`,
        json('PUT', { enabled: true, periodInDays }),
      );

      // Assert
      expect(response.status).toBe(400);
      expect(service.putRotation).not.toHaveBeenCalled();
    });

    it('should rotate on demand and answer 204', async () => {
      // Act
      const response = await routes.request(`/keys/${KEY_ID}/rotations`, { method: 'POST' });

      // Assert
      expect(response.status).toBe(204);
      expect(service.rotateNow).toHaveBeenCalledWith(KEY_ID);
    });
  });

  describe('key state', () => {
    it.each([
      ['enable', 'enableKey'],
      ['disable', 'disableKey'],
    ] as const)('should %s the key and answer 204', async (action, method) => {
      // Act
      const response = await routes.request(`/keys/${KEY_ID}/${action}`, { method: 'POST' });

      // Assert
      expect(response.status).toBe(204);
      expect(service[method]).toHaveBeenCalledWith(KEY_ID);
    });

    it('should schedule the deletion with a 30-day default window', async () => {
      // Act
      const response = await routes.request(`/keys/${KEY_ID}/deletion`, json('POST', {}));

      // Assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        deletion: { deletionDate: '2026-12-21', pendingWindowInDays: 30 },
      });
      expect(service.scheduleDeletion).toHaveBeenCalledWith(KEY_ID, 30);
    });

    it.each([6, 31])('should refuse a waiting period of %d days', async (pendingWindowInDays) => {
      // Act
      const response = await routes.request(
        `/keys/${KEY_ID}/deletion`,
        json('POST', { pendingWindowInDays }),
      );

      // Assert
      expect(response.status).toBe(400);
      expect(service.scheduleDeletion).not.toHaveBeenCalled();
    });

    it('should cancel the deletion and answer 204', async () => {
      // Act
      const response = await routes.request(`/keys/${KEY_ID}/deletion`, { method: 'DELETE' });

      // Assert
      expect(response.status).toBe(204);
      expect(service.cancelDeletion).toHaveBeenCalledWith(KEY_ID);
    });
  });

  describe('aliases', () => {
    it('should create an alias and answer 201', async () => {
      // Act
      const response = await routes.request(
        `/keys/${KEY_ID}/aliases`,
        json('POST', { alias: 'orders/backup' }),
      );

      // Assert
      expect(response.status).toBe(201);
      expect(service.createAlias).toHaveBeenCalledWith(KEY_ID, 'orders/backup');
    });

    it('should delete an alias whose name holds a slash', async () => {
      // Act
      const response = await routes.request(`/aliases/${encodeURIComponent('orders/backup')}`, {
        method: 'DELETE',
      });

      // Assert
      expect(response.status).toBe(204);
      expect(service.deleteAlias).toHaveBeenCalledWith('orders/backup');
    });

    it('should refuse to delete an AWS managed alias', async () => {
      // Act
      const response = await routes.request(`/aliases/${encodeURIComponent('aws/rds')}`, {
        method: 'DELETE',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(service.deleteAlias).not.toHaveBeenCalled();
    });
  });
});
