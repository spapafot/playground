import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, emulatorAvailable, liveApp } from '../../../test/live-emulator.js';
import type { CreditSpecificationSummary, DataProtectionSettings } from './settings-service.js';

const app = liveApp();
const HTTP_NO_CONTENT = 204;

// These settings are account-wide and the emulator is shared: every test restores them
let original: DataProtectionSettings | undefined;
let originalSerialConsole: boolean | undefined;

function put(path: string, body: unknown) {
  return app.request(`/api/ec2/settings${path}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function getDataProtection(): Promise<DataProtectionSettings> {
  const response = await app.request('/api/ec2/settings/data-protection');
  expect(response.status).toBe(200);
  return ((await response.json()) as { dataProtection: DataProtectionSettings }).dataProtection;
}

async function getSerialConsole(): Promise<boolean> {
  const response = await app.request('/api/ec2/settings/serial-console');
  return ((await response.json()) as { serialConsoleAccess: { enabled: boolean } })
    .serialConsoleAccess.enabled;
}

beforeAll(async () => {
  if (!emulatorAvailable) return;
  original = await getDataProtection();
  originalSerialConsole = await getSerialConsole();
});

afterAll(async () => {
  if (!original) return;
  await put('/ebs-encryption', { enabled: original.ebsEncryptionByDefault });
  await put('/image-block-public-access', {
    blocked: original.imageBlockPublicAccessState === 'block-new-sharing',
  });
  await put('/snapshot-block-public-access', {
    state: original.snapshotBlockPublicAccessState ?? 'unblocked',
  });
  await put('/instance-metadata-defaults', original.instanceMetadataDefaults);
  if (originalSerialConsole !== undefined) {
    await put('/serial-console', { enabled: originalSerialConsole });
  }
});

describeLive('EC2 settings against the emulator', () => {
  it('should turn EBS encryption by default on and off', async () => {
    expect((await put('/ebs-encryption', { enabled: true })).status).toBe(HTTP_NO_CONTENT);
    expect((await getDataProtection()).ebsEncryptionByDefault).toBe(true);

    expect((await put('/ebs-encryption', { enabled: false })).status).toBe(HTTP_NO_CONTENT);
    expect((await getDataProtection()).ebsEncryptionByDefault).toBe(false);
  });

  it('should block and unblock public sharing of AMIs and snapshots', async () => {
    await put('/image-block-public-access', { blocked: true });
    await put('/snapshot-block-public-access', { state: 'block-all-sharing' });
    const blocked = await getDataProtection();

    await put('/image-block-public-access', { blocked: false });
    await put('/snapshot-block-public-access', { state: 'unblocked' });
    const unblocked = await getDataProtection();

    expect(blocked.imageBlockPublicAccessState).toBe('block-new-sharing');
    expect(blocked.snapshotBlockPublicAccessState).toBe('block-all-sharing');
    expect(unblocked.imageBlockPublicAccessState).toBe('unblocked');
    expect(unblocked.snapshotBlockPublicAccessState).toBe('unblocked');
  });

  it('should set and clear the IMDS defaults', async () => {
    await put('/instance-metadata-defaults', {
      httpEndpoint: 'enabled',
      httpTokens: 'required',
      httpTokensEnforced: null,
      httpPutResponseHopLimit: 2,
      instanceMetadataTags: 'disabled',
    });
    const set = await getDataProtection();
    await put('/instance-metadata-defaults', {
      httpEndpoint: null,
      httpTokens: null,
      httpTokensEnforced: null,
      httpPutResponseHopLimit: null,
      instanceMetadataTags: null,
    });
    const cleared = await getDataProtection();

    expect(set.instanceMetadataDefaults).toEqual({
      httpEndpoint: 'enabled',
      httpTokens: 'required',
      httpTokensEnforced: null,
      httpPutResponseHopLimit: 2,
      instanceMetadataTags: 'disabled',
    });
    expect(cleared.instanceMetadataDefaults).toEqual({
      httpEndpoint: null,
      httpTokens: null,
      httpTokensEnforced: null,
      httpPutResponseHopLimit: null,
      instanceMetadataTags: null,
    });
  });

  it('should allow and prevent EC2 Serial Console access', async () => {
    await put('/serial-console', { enabled: true });
    const allowed = await getSerialConsole();
    await put('/serial-console', { enabled: false });

    expect(allowed).toBe(true);
    expect(await getSerialConsole()).toBe(false);
  });

  it('should list the zones and the default credit specifications', async () => {
    const zones = await app.request('/api/ec2/settings/zones');
    const credits = await app.request('/api/ec2/settings/credit-specifications');

    const { zones: zoneList } = (await zones.json()) as { zones: Array<{ zoneName: string }> };
    expect(zoneList.map((zone) => zone.zoneName)).toContain('us-east-1a');
    const { creditSpecifications } = (await credits.json()) as {
      creditSpecifications: CreditSpecificationSummary[];
    };
    expect(creditSpecifications.map((item) => item.instanceFamily)).toEqual([
      't2',
      't3',
      't3a',
      't4g',
    ]);
  });
});
