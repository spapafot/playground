import { DeletePublicAccessBlockCommand, PutBucketPolicyCommand } from '@aws-sdk/client-s3';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import { createLiveBucket, expectLive, removeLiveBucket } from '../shared/live-test-helpers.js';
import type { Analyzer, BucketFinding } from './access-analyzer-service.js';

const OTHER_ACCOUNT_ID = '111122223333';
const ANALYZER_PATH = '/access-analyzer';

const config = loadConfig();
const s3 = new ClientFactory(config, new EmulatorConnection(config)).s3;

async function readAnalyzer(): Promise<Analyzer | null> {
  return (await expectLive<{ analyzer: Analyzer | null }>(200, ANALYZER_PATH)).analyzer;
}

async function findingsOf(bucket: string): Promise<BucketFinding[]> {
  const { findings } = await expectLive<{ findings: BucketFinding[] }>(
    200,
    `${ANALYZER_PATH}/findings`,
  );
  return findings.filter(({ bucketName }) => bucketName === bucket);
}

async function allowPrincipal(bucket: string, principal: string, action: string): Promise<void> {
  await s3().send(
    new PutBucketPolicyCommand({
      Bucket: bucket,
      Policy: JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Principal: { AWS: principal },
            Action: action,
            Resource: `arn:aws:s3:::${bucket}/*`,
          },
        ],
      }),
    }),
  );
}

describeLive('IAM Access Analyzer for S3 against the emulator', () => {
  let bucketName = '';
  let createdAnalyzer: string | null = null;

  beforeAll(async () => {
    bucketName = await createLiveBucket('findings');
    await s3().send(new DeletePublicAccessBlockCommand({ Bucket: bucketName }));
    // The account has one analyzer, which may be the user's own: that one stays
    if (await readAnalyzer()) return;
    createdAnalyzer = uniqueName('lc-s3a-analyzer');
    await expectLive(201, ANALYZER_PATH, 'POST', { name: createdAnalyzer });
  });

  afterAll(async () => {
    if (createdAnalyzer) {
      await expectLive(204, `${ANALYZER_PATH}/analyzers/${createdAnalyzer}`, 'DELETE');
    }
    await removeLiveBucket(bucketName);
  });

  it('should find the account analyzer and refuse a second one', async () => {
    expect((await readAnalyzer())?.status).toBe('ACTIVE');
    const refusal = await expectLive<{ error: { code: string } }>(400, ANALYZER_PATH, 'POST', {
      name: uniqueName('lc-s3a-second'),
    });
    expect(refusal.error.code).toBe('ServiceQuotaExceededException');
  });

  it('should follow the policy of a bucket from shared to public to blocked', async () => {
    expect(await findingsOf(bucketName)).toEqual([]);

    await allowPrincipal(bucketName, `arn:aws:iam::${OTHER_ACCOUNT_ID}:root`, 's3:PutObject');
    expect(await findingsOf(bucketName)).toMatchObject([
      { isPublic: false, principals: [OTHER_ACCOUNT_ID], accessLevels: ['Write'] },
    ]);

    await allowPrincipal(bucketName, '*', 's3:GetObject');
    expect(await findingsOf(bucketName)).toMatchObject([
      { isPublic: true, status: 'ACTIVE', accessLevels: ['Read'], isPublicAccessBlocked: false },
    ]);

    await expectLive(204, `${ANALYZER_PATH}/buckets/${bucketName}/block-public-access`, 'POST');
    // The emulator keeps the finding; only the setting changes
    expect(await findingsOf(bucketName)).toMatchObject([
      { isPublic: true, isPublicAccessBlocked: true },
    ]);
  });
});
