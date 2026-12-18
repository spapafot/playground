import crypto from 'node:crypto';
import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import type { Grant } from './grants/grants-service.js';
import type { KeyMaterial } from './key-material/key-material-service.js';
import type { KeyDetail, KeySummary, PublicKey } from './kms-service.js';

// Asymmetric, HMAC and imported keys, their grants and key material. Keys stay listed as Pending
// deletion for 7 days, so each test creates as few keys as it can
const NAME_PREFIX = 'lc-kms';
const MIN_DELETION_WINDOW_DAYS = 7;
const DAY_MS = 86_400_000;
// An on-demand rotation runs in the background: the emulator finishes it about a second later
const ROTATION_POLL_INTERVAL_MS = 250;
const ROTATION_TIMEOUT_MS = 10_000;
const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-kms-grantee';
const ROOT_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    {
      Sid: 'Enable IAM User Permissions',
      Effect: 'Allow',
      Principal: { AWS: 'arn:aws:iam::000000000000:root' },
      Action: 'kms:*',
      Resource: '*',
    },
  ],
});

const app = liveApp();
const createdKeyIds: string[] = [];
const createdAliases: string[] = [];

function keyPath(keyId: string, suffix = ''): string {
  return `/api/kms/keys/${encodeURIComponent(keyId)}${suffix}`;
}

function sendJson(path: string, method: string, body: unknown) {
  return app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function readJson<Body>(response: Response): Promise<Body> {
  return (await response.json()) as Body;
}

async function createKey(body: Record<string, unknown>): Promise<KeySummary> {
  const alias = uniqueName(NAME_PREFIX);
  const response = await sendJson('/api/kms/keys', 'POST', { alias, policy: ROOT_POLICY, ...body });
  expect(response.status).toBe(201);
  const { key } = await readJson<{ key: KeySummary }>(response);
  createdKeyIds.push(key.keyId);
  createdAliases.push(alias);
  return key;
}

async function getKey(keyId: string): Promise<KeyDetail> {
  return (await readJson<{ key: KeyDetail }>(await app.request(keyPath(keyId)))).key;
}

async function listKeyMaterials(keyId: string): Promise<KeyMaterial[]> {
  const response = await app.request(keyPath(keyId, '/key-material'));
  return (await readJson<{ keyMaterials: KeyMaterial[] }>(response)).keyMaterials;
}

async function waitForCurrentMaterial(keyId: string, description: string): Promise<KeyMaterial[]> {
  const deadline = Date.now() + ROTATION_TIMEOUT_MS;
  for (;;) {
    const materials = await listKeyMaterials(keyId);
    const current = materials.find((material) => material.keyMaterialState === 'CURRENT');
    if (current?.description === description || Date.now() > deadline) return materials;
    await new Promise((resolve) => setTimeout(resolve, ROTATION_POLL_INTERVAL_MS));
  }
}

afterAll(async () => {
  for (const alias of createdAliases) {
    await app.request(`/api/kms/aliases/${encodeURIComponent(alias)}`, { method: 'DELETE' });
  }
  for (const keyId of createdKeyIds) {
    await sendJson(keyPath(keyId, '/deletion'), 'POST', {
      pendingWindowInDays: MIN_DELETION_WINDOW_DAYS,
    });
  }
});

describeLive('KMS key types against the emulator', () => {
  it('should create a signing key and answer its public key as PEM', async () => {
    // Act
    const key = await createKey({ keySpec: 'ECC_NIST_P256', keyUsage: 'SIGN_VERIFY' });
    const detail = await getKey(key.keyId);
    const response = await app.request(keyPath(key.keyId, '/public-key'));
    const { publicKey } = await readJson<{ publicKey: PublicKey }>(response);

    // Assert
    expect(detail).toMatchObject({
      keySpec: 'ECC_NIST_P256',
      keyUsage: 'SIGN_VERIFY',
      signingAlgorithms: ['ECDSA_SHA_256'],
    });
    expect(response.status).toBe(200);
    const parsed = crypto.createPublicKey(publicKey.pem);
    expect(parsed.asymmetricKeyDetails?.namedCurve).toBe('prime256v1');
  });

  it('should create an HMAC key and refuse a spec its usage does not allow', async () => {
    // Act
    const key = await createKey({ keySpec: 'HMAC_384', keyUsage: 'GENERATE_VERIFY_MAC' });
    const refused = await sendJson('/api/kms/keys', 'POST', {
      alias: uniqueName(NAME_PREFIX),
      policy: ROOT_POLICY,
      keySpec: 'HMAC_256',
      keyUsage: 'ENCRYPT_DECRYPT',
    });

    // Assert
    expect(key.macAlgorithms).toEqual(['HMAC_SHA_384']);
    expect(refused.status).toBe(400);
  });

  it('should update and clear the description of a key', async () => {
    // Arrange
    const key = await createKey({ description: 'first' });

    // Act
    const update = await sendJson(keyPath(key.keyId, '/description'), 'PUT', {
      description: 'second',
    });
    const updated = await getKey(key.keyId);
    const clear = await sendJson(keyPath(key.keyId, '/description'), 'PUT', { description: '' });
    const cleared = await getKey(key.keyId);

    // Assert
    expect(update.status).toBe(204);
    expect(updated.description).toBe('second');
    expect(clear.status).toBe(204);
    expect(cleared.description).toBe('');
  });

  it('should create, list, retire and revoke grants', async () => {
    // Arrange
    const key = await createKey({});

    // Act
    const first = await sendJson(keyPath(key.keyId, '/grants'), 'POST', {
      granteePrincipal: ROLE_ARN,
      retiringPrincipal: ROLE_ARN,
      operations: ['Encrypt', 'Decrypt'],
      name: uniqueName(NAME_PREFIX),
      encryptionContextSubset: { team: 'payments' },
    });
    const second = await sendJson(keyPath(key.keyId, '/grants'), 'POST', {
      granteePrincipal: ROLE_ARN,
      operations: ['DescribeKey'],
    });
    const wrongUsage = await sendJson(keyPath(key.keyId, '/grants'), 'POST', {
      granteePrincipal: ROLE_ARN,
      operations: ['Sign'],
    });
    const listed = await readJson<{ grants: Grant[] }>(
      await app.request(keyPath(key.keyId, '/grants')),
    );
    const firstId = (await readJson<{ grant: { grantId: string } }>(first)).grant.grantId;
    const secondId = (await readJson<{ grant: { grantId: string } }>(second)).grant.grantId;
    const retire = await app.request(keyPath(key.keyId, `/grants/${firstId}/retire`), {
      method: 'POST',
    });
    const revoke = await app.request(keyPath(key.keyId, `/grants/${secondId}`), {
      method: 'DELETE',
    });
    const after = await readJson<{ grants: Grant[] }>(
      await app.request(keyPath(key.keyId, '/grants')),
    );

    // Assert
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(wrongUsage.status).toBe(400);
    expect(listed.grants.find((grant) => grant.grantId === firstId)).toMatchObject({
      granteePrincipal: ROLE_ARN,
      retiringPrincipal: ROLE_ARN,
      encryptionContextSubset: { team: 'payments' },
    });
    expect(retire.status).toBe(204);
    expect(revoke.status).toBe(204);
    expect(after.grants).toEqual([]);
  });

  it('should import key material, rotate to new material and delete it', async () => {
    // Arrange
    const key = await createKey({ origin: 'EXTERNAL' });
    const expiresAt = new Date(Date.now() + DAY_MS).toISOString();

    // Act
    const pendingImport = await getKey(key.keyId);
    const badLength = await sendJson(keyPath(key.keyId, '/key-material'), 'POST', {
      material: crypto.randomBytes(16).toString('base64'),
      expiresAt: null,
      importType: 'EXISTING_KEY_MATERIAL',
    });
    const first = await sendJson(keyPath(key.keyId, '/key-material'), 'POST', {
      material: crypto.randomBytes(32).toString('base64'),
      expiresAt,
      importType: 'EXISTING_KEY_MATERIAL',
      description: 'first',
    });
    const imported = await getKey(key.keyId);
    const second = await sendJson(keyPath(key.keyId, '/key-material'), 'POST', {
      material: crypto.randomBytes(32).toString('base64'),
      expiresAt: null,
      importType: 'NEW_KEY_MATERIAL',
      description: 'second',
    });
    const beforeRotation = await listKeyMaterials(key.keyId);
    const rotate = await app.request(keyPath(key.keyId, '/rotations'), { method: 'POST' });
    const afterRotation = await waitForCurrentMaterial(key.keyId, 'second');
    const deleteCurrent = await app.request(keyPath(key.keyId, '/key-material'), {
      method: 'DELETE',
    });
    const deleted = await getKey(key.keyId);

    // Assert
    expect(pendingImport.keyState).toBe('PendingImport');
    expect(badLength.status).toBe(400);
    expect(first.status).toBe(201);
    expect(imported).toMatchObject({
      keyState: 'Enabled',
      expirationModel: 'KEY_MATERIAL_EXPIRES',
    });
    expect(second.status).toBe(201);
    expect(beforeRotation.map((material) => material.keyMaterialState)).toEqual([
      'CURRENT',
      'PENDING_ROTATION',
    ]);
    expect(rotate.status).toBe(204);
    expect(afterRotation.find((material) => material.description === 'second')).toMatchObject({
      keyMaterialState: 'CURRENT',
    });
    expect(deleteCurrent.status).toBe(204);
    expect(deleted.keyState).toBe('PendingImport');
  });

  it('should import an elliptic curve private key into an asymmetric key', async () => {
    // Arrange
    const key = await createKey({
      keySpec: 'ECC_NIST_P384',
      keyUsage: 'SIGN_VERIFY',
      origin: 'EXTERNAL',
    });
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'secp384r1' });
    const pem = privateKey.export({ format: 'pem', type: 'pkcs8' });

    // Act
    const response = await sendJson(keyPath(key.keyId, '/key-material'), 'POST', {
      material: Buffer.from(pem).toString('base64'),
      expiresAt: null,
      importType: 'EXISTING_KEY_MATERIAL',
    });
    const detail = await getKey(key.keyId);
    const kmsPublicKey = await readJson<{ publicKey: PublicKey }>(
      await app.request(keyPath(key.keyId, '/public-key')),
    );

    // Assert
    expect(response.status).toBe(201);
    expect(detail.keyState).toBe('Enabled');
    expect(kmsPublicKey.publicKey.pem).toBe(publicKey.export({ format: 'pem', type: 'spki' }));
  });
});
