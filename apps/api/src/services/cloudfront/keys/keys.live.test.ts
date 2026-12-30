import { createSign, generateKeyPairSync, type KeyObject } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  ask,
  expectOk,
  getDistribution,
  LIVE_PREFIX,
  LIVE_TIMEOUT_MS,
  LiveSite,
  send,
  waitForAnswer,
  waitUntilDeployed,
} from '../live-site.js';

const VALID_FOR_SECONDS = 600;
const site = new LiveSite({ 'page.txt': 'a page' });
const groupIds: string[] = [];
const keyIds: string[] = [];

interface KeyPair {
  publicKey: KeyObject;
  privateKey: KeyObject;
}

function createRsaKeyPair(): KeyPair {
  return generateKeyPairSync('rsa', { modulusLength: 2048 });
}

async function createKey({ publicKey }: KeyPair, lineEnd = '\n'): Promise<string> {
  const { publicKey: created } = await expectOk('POST', '/public-keys', {
    name: uniqueName(LIVE_PREFIX),
    description: '',
    encodedKey: String(publicKey.export({ type: 'spki', format: 'pem' })).replaceAll('\n', lineEnd),
  });
  keyIds.push(created.id);
  return created.id;
}

async function createGroup(publicKeyIds: string[]): Promise<string> {
  const { keyGroup } = await expectOk('POST', '/key-groups', {
    name: uniqueName(LIVE_PREFIX),
    description: '',
    publicKeyIds,
  });
  groupIds.push(keyGroup.id);
  return keyGroup.id;
}

function toUrlSafe(bytes: Buffer): string {
  return bytes.toString('base64').replaceAll('+', '-').replaceAll('=', '_').replaceAll('/', '~');
}

/** The path with a signature that allows it until `expires`, as CloudFront documents it. */
function signedPath(
  domainName: string,
  path: string,
  { privateKey }: KeyPair,
  keyId: string,
  expires = Math.floor(Date.now() / 1000) + VALID_FOR_SECONDS,
): string {
  const policy = JSON.stringify({
    Statement: [
      {
        Resource: `http://${domainName}${path}`,
        Condition: { DateLessThan: { 'AWS:EpochTime': expires } },
      },
    ],
  });
  const signature = toUrlSafe(createSign('sha1').update(policy).sign(privateKey));
  return `${path}?Expires=${expires}&Signature=${signature}&Key-Pair-Id=${keyId}`;
}

beforeAll(() => site.setUp(), LIVE_TIMEOUT_MS);
afterAll(async () => {
  await site.tearDown();
  for (const id of groupIds) await send('DELETE', `/key-groups/${id}`);
  for (const id of keyIds) await send('DELETE', `/public-keys/${id}`);
}, LIVE_TIMEOUT_MS);

describeLive('CloudFront key groups (live)', () => {
  it(
    'should answer only signed requests of a behavior that trusts a key group',
    async () => {
      // Arrange
      const [first, second] = [createRsaKeyPair(), createRsaKeyPair()];
      const [firstId, secondId] = [await createKey(first), await createKey(second)];
      const groupId = await createGroup([firstId]);
      const id = await site.createDistribution(true, { trustedKeyGroupIds: [groupId] });
      const { domainName } = await waitUntilDeployed(id);
      const statusOf = async (pair: KeyPair, keyId: string, expires?: number) =>
        (await ask(domainName, signedPath(domainName, '/page.txt', pair, keyId, expires))).status;

      // Assert
      await waitForAnswer(domainName, '/page.txt', 403);
      expect(await statusOf(first, firstId)).toBe(200);
      expect(await statusOf(first, firstId, 1)).toBe(403);
      expect(await statusOf(second, secondId)).toBe(403);

      // Act and assert: an edited group works at once
      const path = `/key-groups/${groupId}`;
      const { name, description, publicKeyIds } = (await expectOk('GET', path)).keyGroup;
      const loaded = { name, description, publicKeyIds };
      await expectOk('PUT', path, { ...loaded, publicKeyIds: [firstId, secondId], loaded });
      expect(await statusOf(second, secondId)).toBe(200);
      const { keyGroup } = await expectOk('GET', path);
      expect(keyGroup).toMatchObject({
        name,
        publicKeyIds: [firstId, secondId],
        usedBy: [{ distributionId: id, pathPatterns: [null] }],
      });

      // Act and assert: what is in use stays, until nobody trusts the group any more
      expect((await send('DELETE', path)).status).toBe(409);
      expect((await send('DELETE', `/public-keys/${firstId}`)).status).toBe(409);
      const [behavior] = (await getDistribution(id)).behaviors;
      expect(behavior).toMatchObject({ trustedKeyGroupIds: [groupId], trustedSigners: [] });
      await expectOk('PUT', `/distributions/${id}/behaviors`, {
        ...behavior,
        trustedKeyGroupIds: [],
        loaded: behavior,
      });
      await waitForAnswer(domainName, '/page.txt', 200);
      await expectOk('DELETE', path);
      await expectOk('DELETE', `/public-keys/${firstId}`);
      expect((await send('GET', path)).status).toBe(404);
      expect((await send('GET', `/public-keys/${firstId}`)).status).toBe(404);
    },
    LIVE_TIMEOUT_MS,
  );

  it('should change only the description of a public key', async () => {
    // Arrange
    const id = await createKey(generateKeyPairSync('ec', { namedCurve: 'P-256' }));
    const groupId = await createGroup([id]);
    const path = `/public-keys/${id}`;
    const { publicKeys: before } = await expectOk('GET', '/public-keys');
    const created = before.find((key: { id: string }) => key.id === id);

    // Act
    await expectOk('PUT', path, {
      description: 'For signed cookies',
      loaded: { description: created.description },
    });

    // Assert
    const { publicKey } = await expectOk('GET', path);
    expect(publicKey).toEqual({
      ...created,
      description: 'For signed cookies',
      keyGroups: [{ id: groupId, name: expect.any(String) }],
    });
  });

  it('should describe a key that is stored with the line ends of Windows', async () => {
    const id = await createKey(createRsaKeyPair(), '\r\n');

    await expectOk('PUT', `/public-keys/${id}`, { description: 'Pasted on Windows' });

    const { publicKey } = await expectOk('GET', `/public-keys/${id}`);
    expect(publicKey.description).toBe('Pasted on Windows');
  });
});
