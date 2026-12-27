import { randomUUID } from 'node:crypto';
import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  deleteLiveHarness,
  deleteLiveRole,
  liveS3Client,
  sendLive,
  underscoreName,
  waitFor,
} from '../agentcore-live-helpers.js';
import type { HarnessDto } from '../harness/harnesses-service.js';
import type { BrowserDto } from '../tools/browsers-service.js';

const TEST_TIMEOUT_MS = 60_000;
/** IAM refuses these characters in the text of a policy, but S3 takes them in a key. */
const FOLDER_ABOVE_LATIN_1 = '\u65e5\u672c';

describeLive('The permissions of a role that AgentCore forms share (live)', () => {
  const bucket = uniqueName('lc-ac-role-bucket');
  const roleName = uniqueName('lc-ac-role-shared');
  const browserIds: string[] = [];
  const harnesses: HarnessDto[] = [];

  async function requestRole(permissions: object): Promise<string> {
    const { status, body } = await sendLive('/service-roles', 'POST', { roleName, ...permissions });
    expect(status, JSON.stringify(body)).toBe(201);
    return (body?.role as { arn: string }).arn;
  }

  async function createBrowser(executionRoleArn: string, folder: string, name?: string) {
    const response = await sendLive('/browsers', 'POST', {
      name: name ?? underscoreName('lc_ac_role'),
      executionRoleArn,
      recordingS3Uri: `s3://${bucket}/${folder}/`,
    });
    if (response.status === 201) browserIds.push((response.body?.browser as BrowserDto).id);
    return response;
  }

  async function listKeys(prefix: string): Promise<string[]> {
    const { Contents = [] } = await liveS3Client().send(
      new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix }),
    );
    return Contents.map(({ Key = '' }) => Key);
  }

  /** The files that a session of the browser leaves in its folder. */
  async function recordSession(browserId: string, folder: string): Promise<string[]> {
    const path = `/browsers/${browserId}/sessions`;
    const started = await sendLive(path, 'POST', { timeoutSeconds: 60 });
    expect(started.status, JSON.stringify(started.body)).toBe(201);
    const { id } = started.body?.session as { id: string };
    expect((await sendLive(`${path}/${id}/stop`, 'POST')).status).toBe(204);
    return waitFor(
      async () => (await listKeys(`${folder}/`)).filter((key) => key.includes(id)),
      (keys) => keys.length > 0,
    );
  }

  async function createHarness(roleArn: string, folder: string): Promise<string> {
    const { status, body } = await sendLive('/harnesses', 'POST', {
      name: underscoreName('lc_ac_role'),
      roleArn,
      modelId: 'amazon.nova-micro-v1:0',
      memory: { type: 'DISABLED' },
      skills: [{ type: 'S3', uri: `s3://${bucket}/skills/${folder}/` }],
    });
    expect(status, JSON.stringify(body)).toBe(201);
    const created = body?.harness as HarnessDto;
    const { id } = created;
    harnesses.push(created);
    await waitFor(
      async () => (await sendLive(`/harnesses/${id}`)).body?.harness as HarnessDto,
      (harness) => harness.status === 'READY',
    );
    return id;
  }

  function invoke(harnessId: string) {
    const message = { sessionId: randomUUID(), text: 'Hello' };
    return sendLive(`/harnesses/${harnessId}/invocations`, 'POST', message);
  }

  beforeAll(async () => {
    await liveS3Client().send(new CreateBucketCommand({ Bucket: bucket }));
    for (const skill of ['first', 'second', 'third', FOLDER_ABOVE_LATIN_1]) {
      const Key = `skills/${skill}/SKILL.md`;
      await liveS3Client().send(new PutObjectCommand({ Bucket: bucket, Key, Body: 'Be short.' }));
    }
  });

  afterAll(async () => {
    for (const id of browserIds) await sendLive(`/browsers/${id}`, 'DELETE');
    for (const harness of harnesses) await deleteLiveHarness(harness);
    await deleteLiveRole(roleName);
    for (const Key of await listKeys('')) {
      await liveS3Client().send(new DeleteObjectCommand({ Bucket: bucket, Key }));
    }
    await liveS3Client().send(new DeleteBucketCommand({ Bucket: bucket }));
  });

  it(
    'should let the first browser record on after others got its role',
    async () => {
      // Arrange
      const roleArn = await requestRole({ recordingS3Uri: `s3://${bucket}/rec-a/` });
      const first = await createBrowser(roleArn, 'rec-a');
      expect(first.status, JSON.stringify(first.body)).toBe(201);
      const { id, name } = first.body?.browser as BrowserDto;

      // Act: a second browser, and a third one whose name is taken
      await requestRole({ recordingS3Uri: `s3://${bucket}/rec-b/` });
      const second = await createBrowser(roleArn, 'rec-b');
      const permissionId = randomUUID();
      await requestRole({ recordingS3Uri: `s3://${bucket}/rec-c/`, permissionId });
      const refused = await createBrowser(roleArn, 'rec-c', name);
      const takenBack = await sendLive(
        `/service-roles/${roleName}/permissions/${permissionId}`,
        'DELETE',
      );
      const withoutPermission = await createBrowser(roleArn, 'rec-c');

      // Assert
      const usage = await sendLive(`/service-roles/${roleName}/usage`);
      expect(usage.body).toEqual({ inUse: true });
      expect(second.status, JSON.stringify(second.body)).toBe(201);
      expect(refused.status).toBe(409);
      expect(takenBack.status).toBe(204);
      expect(withoutPermission.status).toBe(400);
      expect(await recordSession(id, 'rec-a')).not.toHaveLength(0);
      const secondId = (second.body?.browser as BrowserDto).id;
      expect(await recordSession(secondId, 'rec-b')).not.toHaveLength(0);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should let two harnesses with one role read their own skills only',
    async () => {
      // Arrange
      const roleArn = await requestRole({ skillS3Uris: [`s3://${bucket}/skills/first/`] });
      const first = await createHarness(roleArn, 'first');
      await requestRole({ skillS3Uris: [`s3://${bucket}/skills/second/`] });
      const second = await createHarness(roleArn, 'second');
      const third = await createHarness(roleArn, 'third');

      // Act
      const answers = await Promise.all([first, second, third].map(invoke));

      // Assert
      expect(
        answers.map(({ status }) => status),
        JSON.stringify(answers),
      ).toEqual([200, 200, 400]);
      // Each release words it in its own way, but names the object that the role may not read
      const refusal = JSON.stringify(answers[2]?.body);
      expect(refusal).toMatch(/Access ?denied/i);
      expect(refusal).toContain('skills/third/SKILL.md');
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should let a role use folders with characters that a policy cannot hold',
    async () => {
      // Arrange
      const roleArn = await requestRole({
        recordingS3Uri: `s3://${bucket}/rec-${FOLDER_ABOVE_LATIN_1}/`,
        skillS3Uris: [`s3://${bucket}/skills/${FOLDER_ABOVE_LATIN_1}/`],
      });

      // Act
      const browser = await createBrowser(roleArn, `rec-${FOLDER_ABOVE_LATIN_1}`);
      const answer = await invoke(await createHarness(roleArn, FOLDER_ABOVE_LATIN_1));

      // Assert
      expect(browser.status, JSON.stringify(browser.body)).toBe(201);
      expect(answer.status, JSON.stringify(answer.body)).toBeLessThan(400);
    },
    TEST_TIMEOUT_MS,
  );
});
