import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { createTestCa, createTestRevocationList } from './test-ca-certificate.js';
import type { TrustStoreRevocationSummary, TrustStoreSummary } from './trust-stores-service.js';

const NAME_PREFIX = 'lc-ec2-lb';
const BUNDLE_KEY = 'ca/bundle.pem';
const GARBAGE_KEY = 'ca/garbage.pem';
const REVOCATION_LIST_KEY = 'crl/revoked clients.pem';
const STATE_TIMEOUT_MS = 10_000;
const POLL_INTERVAL_MS = 250;

const app = liveApp();
const ca = createTestCa(`${NAME_PREFIX}-test-ca`);
const revocationList = createTestRevocationList(ca, [7, 9]);
const bucket = uniqueName(NAME_PREFIX);
const trustStoreName = uniqueName(NAME_PREFIX).slice(0, 32);
let bucketCreated = false;
let trustStoreCreated = false;

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`/api/ec2/trust-stores${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function getTrustStore(): Promise<TrustStoreSummary> {
  const response = await send(`/${trustStoreName}`);
  expect(response.status).toBe(200);
  return ((await response.json()) as { trustStore: TrustStoreSummary }).trustStore;
}

async function waitForStatus(status: string): Promise<TrustStoreSummary> {
  const deadline = Date.now() + STATE_TIMEOUT_MS;
  for (;;) {
    const trustStore = await getTrustStore();
    if (trustStore.status === status || Date.now() > deadline) return trustStore;
    await sleep(POLL_INTERVAL_MS);
  }
}

async function upload(key: string, body: string): Promise<void> {
  const response = await app.request(
    `/api/s3/buckets/${bucket}/object?key=${encodeURIComponent(key)}`,
    { method: 'PUT', headers: { 'Content-Type': 'application/x-pem-file' }, body },
  );
  expect(response.status).toBe(201);
}

describeLive('EC2 trust stores against the emulator', () => {
  beforeAll(async () => {
    const created = await app.request('/api/s3/buckets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: bucket }),
    });
    expect(created.status).toBe(201);
    bucketCreated = true;
    await upload(BUNDLE_KEY, ca.certificate);
    await upload(GARBAGE_KEY, 'not a certificate');
    await upload(REVOCATION_LIST_KEY, revocationList);
  });

  afterAll(async () => {
    if (trustStoreCreated) await send(`/${trustStoreName}`, 'DELETE');
    if (bucketCreated) {
      await app.request(`/api/s3/buckets/${bucket}/empty`, { method: 'POST' });
      await app.request(`/api/s3/buckets/${bucket}`, { method: 'DELETE' });
    }
  });

  it('should create a trust store from the S3 bundle and list it once active', async () => {
    const created = await send('', 'POST', {
      name: trustStoreName,
      s3Uri: `s3://${bucket}/${BUNDLE_KEY}`,
      tags: [{ key: 'env', value: 'live' }],
    });
    trustStoreCreated = created.status === 201;
    const active = await waitForStatus('ACTIVE');
    const list = (await (await send('')).json()) as { trustStores: TrustStoreSummary[] };
    const tags = (await (await send(`/${trustStoreName}/tags`)).json()) as { tags: unknown };

    expect(created.status).toBe(201);
    expect(active).toMatchObject({ name: trustStoreName, numberOfCaCertificates: 1 });
    expect(active.arn).toContain(':truststore/');
    expect(list.trustStores.map((trustStore) => trustStore.name)).toContain(trustStoreName);
    expect(tags).toEqual({ tags: [{ key: 'env', value: 'live' }] });
  });

  it('should refuse a bundle that holds no certificate', async () => {
    const response = await send('', 'POST', {
      name: `${trustStoreName.slice(0, 28)}-bad`,
      s3Uri: `s3://${bucket}/${GARBAGE_KEY}`,
    });

    expect(response.status).toBe(400);
  });

  it('should refuse a name in use and a version that the object does not have', async () => {
    // Arrange
    const s3Uri = `s3://${bucket}/${BUNDLE_KEY}`;

    // Act
    const taken = await send('', 'POST', { name: trustStoreName, s3Uri });
    const version = await send('', 'POST', {
      name: uniqueName('lc-ts'),
      s3Uri,
      objectVersion: 'abc',
    });

    // Assert
    expect(taken.status).toBe(409);
    expect(await taken.json()).toMatchObject({ error: { code: 'DuplicateTrustStoreName' } });
    expect(version.status).toBe(400);
    expect(await version.json()).toMatchObject({
      error: { message: `objectVersion: The CA bundle ${s3Uri} has no version abc.` },
    });
  });

  it('should update the CA bundle and list no associations', async () => {
    const updated = await send(`/${trustStoreName}/ca-bundle`, 'PUT', {
      s3Uri: `s3://${bucket}/${BUNDLE_KEY}`,
    });
    const associations = await send(`/${trustStoreName}/associations`);

    expect(updated.status).toBe(204);
    expect(await associations.json()).toEqual({ associations: [] });
  });

  it('should download the CA bundle', async () => {
    const response = await send(`/${trustStoreName}/ca-bundle`);

    expect(await response.json()).toEqual({
      caBundle: { fileName: `${trustStoreName}-ca-bundle.pem`, content: ca.certificate },
    });
  });

  it('should add, count, download and remove a revocation list', async () => {
    const path = `/${trustStoreName}/revocations`;
    const s3Uri = `s3://${bucket}/${REVOCATION_LIST_KEY}`;
    const added = await send(path, 'POST', { s3Uri });
    const { revocation } = (await added.json()) as { revocation: TrustStoreRevocationSummary };
    const { totalRevokedEntries } = await getTrustStore();
    const listed: unknown = await (await send(path)).json();
    const content: unknown = await (
      await send(`${path}/${revocation.revocationId}/content`)
    ).json();
    const removed = await send(`${path}/${revocation.revocationId}`, 'DELETE');
    const missing = await send(`${path}/${revocation.revocationId}`, 'DELETE');

    expect(added.status).toBe(201);
    expect(revocation).toMatchObject({ type: 'CRL', numberOfRevokedEntries: 2 });
    expect(totalRevokedEntries).toBe(2);
    expect(listed).toEqual({ revocations: [revocation] });
    expect(content).toMatchObject({ revocationList: { content: revocationList } });
    expect([removed.status, missing.status]).toEqual([204, 404]);
  });

  it('should create a trust store with its revocation lists', async () => {
    const name = `${trustStoreName.slice(0, 28)}-crl`;
    const created = await send('', 'POST', {
      name,
      s3Uri: `s3://${bucket}/${BUNDLE_KEY}`,
      revocations: [{ s3Uri: `s3://${bucket}/${REVOCATION_LIST_KEY}` }],
    });
    const listed: unknown = await (await send(`/${name}/revocations`)).json();
    const deleted = await send(`/${name}`, 'DELETE');

    expect(created.status).toBe(201);
    expect(listed).toMatchObject({ revocations: [{ numberOfRevokedEntries: 2 }] });
    expect(deleted.status).toBe(204);
  });

  it('should delete the trust store', async () => {
    const deleted = await send(`/${trustStoreName}`, 'DELETE');
    const missing = await send(`/${trustStoreName}`);
    trustStoreCreated = deleted.status !== 204;

    expect(deleted.status).toBe(204);
    expect(missing.status).toBe(404);
  });
});
