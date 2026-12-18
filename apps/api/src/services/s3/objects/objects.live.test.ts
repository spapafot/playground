import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import { getFromEmulator, putTextObject, removeBuckets, sendS3 } from '../s3-live-test.js';
import type { ObjectDetails } from './object-details.js';
import type { ObjectVersion, ObjectVersionListing } from './object-listing.js';
import type { DeleteResult } from './objects-service.js';

const ONE_HOUR_MS = 3_600_000;

describeLive('S3 objects on the emulator', () => {
  const bucket = uniqueName('lc-s3b-objects');
  const path = `/buckets/${bucket}`;

  async function getObject(key: string, versionId?: string): Promise<ObjectDetails> {
    const search = new URLSearchParams({ key, ...(versionId ? { versionId } : {}) });
    return (await sendS3<{ object: ObjectDetails }>(`${path}/object?${search}`)).body.object;
  }

  async function getVersions(key: string): Promise<ObjectVersion[]> {
    const search = new URLSearchParams({ key });
    const { body } = await sendS3<{ versions: ObjectVersion[] }>(
      `${path}/object/versions?${search}`,
    );
    return body.versions;
  }

  beforeAll(async () => {
    await sendS3('/buckets', 'POST', { name: bucket, versioning: true, objectLock: true });
    await sendS3(`${path}/ownership`, 'PUT', { ownership: 'ObjectWriter' });
    await sendS3(`${path}/public-access-block`, 'PUT', {
      blockPublicAcls: false,
      ignorePublicAcls: false,
      blockPublicPolicy: true,
      restrictPublicBuckets: true,
    });
  });

  afterAll(async () => {
    await removeBuckets([bucket]);
  });

  it('should list versions and delete markers, and open an old version', async () => {
    await putTextObject(bucket, 'docs/ü 1.txt', 'one');
    await putTextObject(bucket, 'docs/ü 1.txt', 'second');
    await putTextObject(bucket, 'docs/ü 1.txt.bak', 'other');
    await sendS3(`${path}/objects`, 'DELETE', { keys: ['docs/ü 1.txt'] });

    const versions = await getVersions('docs/ü 1.txt');
    const listing = await sendS3<ObjectVersionListing>(`${path}/object-versions?prefix=docs%2F`);

    expect(versions.map((version) => version.isDeleteMarker)).toEqual([true, false, false]);
    expect(listing.body.versions).toHaveLength(4);
    const oldest = versions.at(-1)?.versionId ?? '';
    expect(await getObject('docs/ü 1.txt', oldest)).toMatchObject({ size: 3, versionId: oldest });
  });

  it('should describe owner, checksum and encryption of an object', async () => {
    await putTextObject(bucket, 'plain.txt', 'plain');

    const object = await getObject('plain.txt');

    expect(object.owner).toMatch(/^[0-9a-f]{64}$/);
    expect(object.encryption).toMatchObject({ type: 'AES256' });
    expect(object.checksum?.value).toBeTruthy();
    expect(object.retention).toBeNull();
  });

  it('should protect a version until hold and retention are lifted', async () => {
    await putTextObject(bucket, 'locked.txt', 'locked');
    const { versionId } = await getObject('locked.txt');
    const query = new URLSearchParams({ key: 'locked.txt', versionId: versionId ?? '' });
    const retainUntil = new Date(Date.now() + ONE_HOUR_MS).toISOString();
    const deleteVersion = () =>
      sendS3<DeleteResult>(`${path}/objects`, 'DELETE', {
        versions: [{ key: 'locked.txt', versionId }],
      });

    await sendS3(`${path}/object/legal-hold?${query}`, 'PUT', { enabled: true });
    await sendS3(`${path}/object/retention?${query}`, 'PUT', {
      retention: { mode: 'GOVERNANCE', retainUntil },
    });
    const kept = await deleteVersion();
    const locked = await getObject('locked.txt');

    expect(kept.body.failed).toHaveLength(1);
    expect(locked.legalHold).toBe(true);
    expect(locked.retention?.mode).toBe('GOVERNANCE');

    const refused = await sendS3(`${path}/object/retention?${query}`, 'PUT', { retention: null });
    const lifted = await sendS3(`${path}/object/retention?${query}`, 'PUT', {
      retention: null,
      bypassGovernance: true,
    });
    await sendS3(`${path}/object/legal-hold?${query}`, 'PUT', { enabled: false });

    expect([refused.status, lifted.status]).toEqual([403, 204]);
    expect((await deleteVersion()).body).toEqual({ deletedCount: 1, failed: [] });
  });

  it('should grant public access through the ACL and by a signed link', async () => {
    await putTextObject(bucket, 'shared/a b.txt', 'shared');
    const query = new URLSearchParams({ key: 'shared/a b.txt' });
    const signed = await sendS3<{ url: string }>(`${path}/object/presigned-url?${query}`, 'POST', {
      expiresInSeconds: 60,
    });
    const plainUrl = signed.body.url.slice(0, signed.body.url.indexOf('?'));
    const before = await getFromEmulator(plainUrl);

    const saved = await sendS3(`${path}/object/acl?${query}`, 'PUT', {
      grants: [
        { grantee: 'owner', permissions: ['READ', 'READ_ACP', 'WRITE_ACP'] },
        { grantee: 'everyone', permissions: ['READ'] },
      ],
    });

    expect(await getFromEmulator(signed.body.url)).toEqual({ status: 200, body: 'shared' });
    expect(before.status).toBe(403);
    expect(saved.status).toBe(204);
    expect(await getFromEmulator(plainUrl)).toEqual({ status: 200, body: 'shared' });
    const { body } = await sendS3(`${path}/object/acl?${query}`);
    expect(body).toMatchObject({
      acl: { grants: [{ grantee: 'owner' }, { grantee: 'everyone', permissions: ['READ'] }] },
    });
  });
});
