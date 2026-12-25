import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import { callRoute } from '../shared/area-test-context.js';
import {
  createLiveBucket,
  expectLive,
  liveS3App,
  removeLiveBucket,
} from '../shared/live-test-helpers.js';
import type { PublicAccessBlock } from '../shared/public-access-block.js';

const SETTINGS_PATH = '/account-settings/public-access-block';
const ALLOW_PUBLIC: PublicAccessBlock = {
  blockPublicAcls: false,
  ignorePublicAcls: false,
  blockPublicPolicy: false,
  restrictPublicBuckets: false,
};

async function getSettings(): Promise<PublicAccessBlock> {
  const { settings } = await expectLive<{ settings: { publicAccessBlock: PublicAccessBlock } }>(
    200,
    '/account-settings',
  );
  return settings.publicAccessBlock;
}

describeLive('S3 account settings against the emulator', () => {
  const accessPoint = uniqueName('lc-s3a-acct');
  let bucket = '';
  let originalSettings = ALLOW_PUBLIC;

  beforeAll(async () => {
    originalSettings = await getSettings();
    bucket = await createLiveBucket('acct');
  });

  // The setting is account-wide, so leaving it on would break every other service's public policy
  afterAll(async () => {
    await expectLive(204, SETTINGS_PATH, 'PUT', originalSettings);
    await callRoute(liveS3App, `/api/s3/access-points/${accessPoint}`, 'DELETE');
    await removeLiveBucket(bucket);
  });

  it('should refuse a public access point policy while the account blocks them', async () => {
    await expectLive(201, '/access-points', 'POST', {
      name: accessPoint,
      bucket,
      publicAccessBlock: ALLOW_PUBLIC,
    });
    const policy = JSON.stringify({
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: '*',
          Action: 's3:GetObject',
          Resource: `arn:aws:s3:us-east-1:000000000000:accesspoint/${accessPoint}/object/*`,
        },
      ],
    });

    // Only the setting that changes is sent; the three others stay as they are
    await expectLive(204, SETTINGS_PATH, 'PUT', ALLOW_PUBLIC);
    await expectLive(204, SETTINGS_PATH, 'PUT', { blockPublicPolicy: true });
    expect(await getSettings()).toEqual({ ...ALLOW_PUBLIC, blockPublicPolicy: true });
    await expectLive(403, `/access-points/${accessPoint}/policy`, 'PUT', { policy });

    await expectLive(204, SETTINGS_PATH, 'PUT', ALLOW_PUBLIC);
    await expectLive(204, `/access-points/${accessPoint}/policy`, 'PUT', { policy });
  });
});
