import { DeleteKeyPairCommand, EC2Client } from '@aws-sdk/client-ec2';
import { generateKeyPairSync } from 'node:crypto';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { CreatedKeyPair, KeyPairSummary } from './key-pairs-service.js';

const NAME_PREFIX = 'lc-ec2-net-key';
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const ED25519_KEY_TYPE = 'ssh-ed25519';

const app = liveApp();
const config = loadConfig();
const getSeedClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'ec2-key-pairs-live',
  (baseConfig) => new EC2Client(baseConfig),
);
const createdNames = new Set<string>();

function send(path: string, method: string, body?: unknown) {
  return app.request(`/api/ec2/key-pairs${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function listKeyPairs(): Promise<KeyPairSummary[]> {
  return ((await (await send('', 'GET')).json()) as { keyPairs: KeyPairSummary[] }).keyPairs;
}

/** An OpenSSH "ssh-ed25519 AAAA..." line: the key type and the raw key, length-prefixed. */
function openSshEd25519PublicKey(): string {
  const { publicKey } = generateKeyPairSync('ed25519');
  const rawKey = Buffer.from(publicKey.export({ format: 'jwk' }).x ?? '', 'base64url');
  const field = (value: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(value.length);
    return Buffer.concat([length, value]);
  };
  const blob = Buffer.concat([field(Buffer.from(ED25519_KEY_TYPE)), field(rawKey)]);
  return `${ED25519_KEY_TYPE} ${blob.toString('base64')} live-test`;
}

afterAll(async () => {
  for (const keyName of createdNames) {
    await getSeedClient()
      .send(new DeleteKeyPairCommand({ KeyName: keyName }))
      .catch(() => undefined);
  }
});

describeLive('EC2 key pairs against the emulator', () => {
  it('should create an RSA .pem key pair, return its private key once and list it', async () => {
    // Arrange
    const keyName = uniqueName(NAME_PREFIX);
    createdNames.add(keyName);

    // Act
    const response = await send('', 'POST', {
      keyName,
      keyType: 'rsa',
      keyFormat: 'pem',
      tags: [{ key: 'team', value: 'live' }],
    });

    // Assert
    expect(response.status).toBe(HTTP_CREATED);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const { keyPair } = (await response.json()) as { keyPair: CreatedKeyPair };
    expect(keyPair.keyMaterial).toMatch(/^-----BEGIN RSA PRIVATE KEY-----/);
    const listed = (await listKeyPairs()).find((item) => item.keyName === keyName);
    expect(listed).toMatchObject({
      keyPairId: keyPair.keyPairId,
      keyType: 'rsa',
      tags: [{ key: 'team', value: 'live' }],
    });
    expect(listed).not.toHaveProperty('keyMaterial');
  });

  it('should create an ED25519 .ppk key pair and refuse a duplicate name with 409', async () => {
    // Arrange
    const keyName = uniqueName(NAME_PREFIX);
    createdNames.add(keyName);

    // Act
    const created = await send('', 'POST', { keyName, keyType: 'ed25519', keyFormat: 'ppk' });
    const duplicate = await send('', 'POST', { keyName });

    // Assert
    const { keyPair } = (await created.json()) as { keyPair: CreatedKeyPair };
    expect(keyPair.keyMaterial).toMatch(/^PuTTY-User-Key-File-2: ssh-ed25519/);
    expect(duplicate.status).toBe(409);
  });

  it('should replace the tags of a key pair by its ID', async () => {
    // Arrange
    const keyName = uniqueName(NAME_PREFIX);
    createdNames.add(keyName);
    const tags = [{ key: 'team', value: 'live' }];
    const created = await send('', 'POST', { keyName, tags });
    const { keyPair } = (await created.json()) as { keyPair: CreatedKeyPair };

    // Act
    const response = await app.request(`/api/ec2/tags/${keyPair.keyPairId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tags: [{ key: 'stage', value: 'test' }] }),
    });

    // Assert
    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect((await listKeyPairs()).find((item) => item.keyName === keyName)?.tags).toEqual([
      { key: 'stage', value: 'test' },
    ]);
  });

  it('should import an OpenSSH public key and delete the key pair by its ID', async () => {
    // Arrange
    const keyName = uniqueName(NAME_PREFIX);
    createdNames.add(keyName);
    const imported = await send('/import', 'POST', {
      keyName,
      publicKeyMaterial: openSshEd25519PublicKey(),
    });
    expect(imported.status).toBe(HTTP_CREATED);
    const { keyPair } = (await imported.json()) as { keyPair: KeyPairSummary };
    // An ED25519 fingerprint is a base64 SHA-256 digest (with a "SHA256:" prefix up to 1.0.553)
    expect(keyPair.keyFingerprint).toMatch(/^(SHA256:)?[A-Za-z0-9+/]{43}=?$/);

    // Act
    const response = await send(`/${keyPair.keyPairId}`, 'DELETE');

    // Assert
    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect((await listKeyPairs()).map((item) => item.keyName)).not.toContain(keyName);
  });

  it('should answer 400 for a public key that is not one', async () => {
    // Act
    const response = await send('/import', 'POST', {
      keyName: uniqueName(NAME_PREFIX),
      publicKeyMaterial: 'not a key',
    });

    // Assert
    expect(response.status).toBe(400);
    // InvalidKeyPair.Format up to release 1.0.553
    expect(await response.json()).toMatchObject({ error: { code: 'InvalidKey.Format' } });
  });
});
