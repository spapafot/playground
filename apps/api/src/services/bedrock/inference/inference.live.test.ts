import { CreateRoleCommand } from '@aws-sdk/client-iam';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { createLiveBedrockContext } from '../bedrock-live-context.js';
import type { BatchInferenceJobDto } from './batch-inference-service.js';
import type { InferenceProfileDto } from './inference-profiles-service.js';
import type { PromptRouterDto } from './prompt-routers-service.js';
import type { ProvisionedThroughputDto } from './provisioned-throughput-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
const HTTP_CONFLICT = 409;
const HTTP_NOT_FOUND = 404;
const DEFAULT_ROUTER_COUNT = 3;
// Release 1.0.1111 dropped the Claude 3 foundation models from the catalog
const HAIKU_ID = 'anthropic.claude-haiku-4-5-20251001-v1:0';
const HAIKU_PROFILE_ID = `us.${HAIKU_ID}`;
const HAIKU_PROFILE_REGIONS = ['us-east-1', 'us-east-2', 'us-west-2'];
const PROVISIONED_MODEL_ID = 'cohere.command-text-v14:7:4k';
const SONNET_PROFILE_ID = 'us.anthropic.claude-sonnet-4-5-20250929-v1:0';
const POLL_INTERVAL_MS = 1000;
const JOB_TIMEOUT_MS = 60_000;
const FINAL_JOB_STATUSES = new Set(['Completed', 'PartiallyCompleted', 'Failed', 'Stopped']);
const INPUT_KEY = 'in/records.jsonl';
const INPUT_RECORDS = [1, 2]
  .map((index) =>
    JSON.stringify({
      recordId: `r${index}`,
      modelInput: {
        anthropic_version: 'bedrock-2023-05-31',
        max_tokens: 20,
        messages: [{ role: 'user', content: [{ type: 'text', text: `Question ${index}` }] }],
      },
    }),
  )
  .join('\n');

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describeLive('Bedrock inference (live)', () => {
  const app = liveApp();
  const bucketName = uniqueName('lc-bedrock-inference');
  const roleName = uniqueName('lc-bedrock-inference-role');
  const createdProfileIds: string[] = [];
  const createdRouterArns: string[] = [];
  const createdThroughputArns: string[] = [];
  let roleArn = '';

  async function send(path: string, method = 'GET', body?: unknown) {
    const response = await app.request(`/api${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
  }

  async function profileArn(id: string): Promise<string> {
    const response = await send(`/bedrock/inference-profiles/${encodeURIComponent(id)}`);
    expect(response.status).toBe(200);
    return (response.body as { inferenceProfile: InferenceProfileDto }).inferenceProfile.arn;
  }

  async function waitForJob(id: string, done: (status: string) => boolean) {
    const deadline = Date.now() + JOB_TIMEOUT_MS;
    for (;;) {
      const response = await send(`/bedrock/batch-inference-jobs/${id}`);
      expect(response.status).toBe(200);
      const { job } = response.body as { job: BatchInferenceJobDto };
      if (done(job.status ?? '') || Date.now() > deadline) return job;
      await sleep(POLL_INTERVAL_MS);
    }
  }

  beforeAll(async () => {
    const bucket = await send('/s3/buckets', 'POST', { name: bucketName });
    expect(bucket.status, JSON.stringify(bucket.body)).toBe(HTTP_CREATED);
    const upload = await app.request(
      `/api/s3/buckets/${bucketName}/object?key=${encodeURIComponent(INPUT_KEY)}`,
      { method: 'PUT', headers: { 'Content-Type': 'application/jsonl' }, body: INPUT_RECORDS },
    );
    expect(upload.status).toBe(HTTP_CREATED);
    const role = await send('/bedrock/service-roles', 'POST', { roleName });
    expect(role.status, JSON.stringify(role.body)).toBe(HTTP_CREATED);
    roleArn = (role.body as { role: { arn: string } }).role.arn;
  });

  afterAll(async () => {
    for (const id of createdProfileIds) {
      await send(`/bedrock/inference-profiles/${encodeURIComponent(id)}`, 'DELETE');
    }
    for (const arn of createdRouterArns) {
      await send(`/bedrock/prompt-routers/${encodeURIComponent(arn)}`, 'DELETE');
    }
    for (const arn of createdThroughputArns) {
      await send(`/bedrock/provisioned-throughputs/${encodeURIComponent(arn)}`, 'DELETE');
    }
    await send(`/s3/buckets/${bucketName}/empty`, 'POST');
    await send(`/s3/buckets/${bucketName}`, 'DELETE');
    await send(`/iam/roles/${roleName}`, 'DELETE');
  });

  it('should use a role that it made again and delete it, and no other', async () => {
    // Arrange
    const ownRole = `${roleName}-own`;
    const otherRole = `${roleName}-other`;
    const trustPolicy = { Version: '2012-10-17', Statement: [] };
    await send('/bedrock/service-roles', 'POST', { roleName: ownRole });
    await createLiveBedrockContext()
      .iam()
      .send(
        new CreateRoleCommand({
          RoleName: otherRole,
          AssumeRolePolicyDocument: JSON.stringify(trustPolicy),
        }),
      );

    // Act
    const ownAgain = await send('/bedrock/service-roles', 'POST', { roleName: ownRole });
    const otherAgain = await send('/bedrock/service-roles', 'POST', { roleName: otherRole });
    const own = await send(`/bedrock/service-roles/${ownRole}`, 'DELETE');
    const other = await send(`/bedrock/service-roles/${otherRole}`, 'DELETE');
    const rolesLeft = await send('/bedrock/service-roles');
    await send(`/iam/roles/${otherRole}`, 'DELETE');

    // Assert
    expect(ownAgain.body).toMatchObject({ role: { name: ownRole }, created: false });
    expect(otherAgain.status).toBe(HTTP_CONFLICT);
    expect(own.status).toBe(HTTP_NO_CONTENT);
    expect(other.status).toBe(HTTP_BAD_REQUEST);
    const { roles } = rolesLeft.body as { roles: { name: string }[] };
    expect(roles.map(({ name }) => name)).not.toContain(ownRole);
    expect(roles.map(({ name }) => name)).toContain(otherRole);
  });

  it('should list the system profiles with their Regions', async () => {
    // Act
    const response = await send('/bedrock/inference-profiles');

    // Assert
    expect(response.status).toBe(200);
    const { inferenceProfiles } = response.body as { inferenceProfiles: InferenceProfileDto[] };
    // The emulator's catalog grows with each release (15 profiles on 1.0.553, 94 on 1.0.1111)
    expect(inferenceProfiles.length).toBeGreaterThan(0);
    const haiku = inferenceProfiles.find((profile) => profile.id === HAIKU_PROFILE_ID);
    expect(haiku?.type).toBe('SYSTEM_DEFINED');
    expect(haiku?.models.map((model) => model.region)).toEqual(HAIKU_PROFILE_REGIONS);
  });

  it('should create, tag and delete an application profile', async () => {
    // Arrange
    const name = uniqueName('lc-bedrock-inference-profile');
    const copyFrom = await profileArn(HAIKU_PROFILE_ID);

    // Act
    const created = await send('/bedrock/inference-profiles', 'POST', {
      name,
      description: 'Playground live test',
      copyFrom,
      tags: { team: 'lc' },
    });

    // Assert
    expect(created.status, JSON.stringify(created.body)).toBe(HTTP_CREATED);
    const profile = (created.body as { inferenceProfile: InferenceProfileDto }).inferenceProfile;
    createdProfileIds.push(profile.id);
    expect(profile).toMatchObject({ name, type: 'APPLICATION', status: 'ACTIVE' });
    expect(profile.models[0]?.modelId).toBe(HAIKU_ID);

    const listed = await send('/bedrock/inference-profiles?type=APPLICATION');
    const applicationProfiles = (listed.body as { inferenceProfiles: InferenceProfileDto[] })
      .inferenceProfiles;
    expect(applicationProfiles.map((candidate) => candidate.id)).toContain(profile.id);

    const tagsPath = `/bedrock/inference-profiles/${profile.id}/tags`;
    expect((await send(tagsPath)).body).toEqual({ tags: { team: 'lc' } });
    expect((await send(tagsPath, 'PUT', { tags: { env: 'live' } })).status).toBe(HTTP_NO_CONTENT);
    expect((await send(tagsPath)).body).toEqual({ tags: { env: 'live' } });

    const deleted = await send(`/bedrock/inference-profiles/${profile.id}`, 'DELETE');
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    createdProfileIds.splice(createdProfileIds.indexOf(profile.id), 1);
    expect((await send(`/bedrock/inference-profiles/${profile.id}`)).status).toBe(HTTP_NOT_FOUND);
  });

  it('should answer 404 for the tags of a system profile', async () => {
    // Act
    const response = await send(
      `/bedrock/inference-profiles/${encodeURIComponent(HAIKU_PROFILE_ID)}/tags`,
    );

    // Assert
    expect(response.status).toBe(HTTP_NOT_FOUND);
  });

  it('should configure and delete a prompt router, and keep the default ones', async () => {
    // Arrange
    const defaults = await send('/bedrock/prompt-routers');
    const defaultRouters = (defaults.body as { promptRouters: PromptRouterDto[] }).promptRouters;
    expect(defaultRouters).toHaveLength(DEFAULT_ROUTER_COUNT);
    const modelArns = [await profileArn(HAIKU_PROFILE_ID), await profileArn(SONNET_PROFILE_ID)];
    const name = uniqueName('lc-bedrock-inference-router');
    const input = {
      name,
      description: 'Playground live test',
      modelArns,
      fallbackModelArn: modelArns[1],
      responseQualityDifference: 25,
    };

    // Act
    const created = await send('/bedrock/prompt-routers', 'POST', input);

    // Assert
    expect(created.status, JSON.stringify(created.body)).toBe(HTTP_CREATED);
    const router = (created.body as { promptRouter: PromptRouterDto }).promptRouter;
    createdRouterArns.push(router.arn);
    expect(router).toMatchObject({
      name,
      type: 'custom',
      modelArns,
      fallbackModelArn: modelArns[1],
      responseQualityDifference: 25,
    });
    const custom = await send('/bedrock/prompt-routers?type=custom');
    expect(
      (custom.body as { promptRouters: PromptRouterDto[] }).promptRouters.map((item) => item.arn),
    ).toContain(router.arn);
    // The emulator answers a duplicate name with a 400 ValidationException "... already exists",
    // which Playground maps to 409
    expect((await send('/bedrock/prompt-routers', 'POST', input)).status).toBe(HTTP_CONFLICT);
    const defaultArn = encodeURIComponent(defaultRouters[0]?.arn ?? '');
    expect((await send(`/bedrock/prompt-routers/${defaultArn}`, 'DELETE')).status).toBe(
      HTTP_BAD_REQUEST,
    );

    const routerPath = `/bedrock/prompt-routers/${encodeURIComponent(router.arn)}`;
    expect((await send(routerPath, 'DELETE')).status).toBe(HTTP_NO_CONTENT);
    createdRouterArns.splice(createdRouterArns.indexOf(router.arn), 1);
    expect((await send(routerPath)).status).toBe(HTTP_NOT_FOUND);
  });

  it(
    'should run a batch job to the end and write its output',
    async () => {
      // Arrange
      const jobName = uniqueName('lc-bedrock-inference-job');

      // Act
      const created = await send('/bedrock/batch-inference-jobs', 'POST', {
        jobName,
        modelId: HAIKU_ID,
        invocationType: 'InvokeModel',
        inputS3Uri: `s3://${bucketName}/${INPUT_KEY}`,
        outputS3Uri: `s3://${bucketName}/out/`,
        roleArn,
        timeoutHours: 24,
      });

      // Assert
      expect(created.status, JSON.stringify(created.body)).toBe(HTTP_CREATED);
      const { job } = created.body as { job: BatchInferenceJobDto };
      expect(job).toMatchObject({ name: jobName, modelId: HAIKU_ID, timeoutHours: 24 });
      const finished = await waitForJob(job.id, (status) => FINAL_JOB_STATUSES.has(status));
      expect(finished.status).toBe('Completed');
      expect(finished.records).toEqual({ total: 2, processed: 2, success: 2, error: 0 });
      const listed = await send('/bedrock/batch-inference-jobs');
      const jobs = (listed.body as { jobs: BatchInferenceJobDto[] }).jobs;
      expect(jobs.map((candidate) => candidate.id)).toContain(job.id);
      const objects = await send(`/s3/buckets/${bucketName}/objects?prefix=out/${job.id}/`);
      expect(JSON.stringify(objects.body)).toContain(`out/${job.id}/records.jsonl.out`);
    },
    JOB_TIMEOUT_MS + POLL_INTERVAL_MS * 10,
  );

  it(
    'should stop a submitted batch job',
    async () => {
      // Arrange
      const created = await send('/bedrock/batch-inference-jobs', 'POST', {
        jobName: uniqueName('lc-bedrock-inference-stop'),
        modelId: HAIKU_ID,
        invocationType: 'Converse',
        inputS3Uri: `s3://${bucketName}/${INPUT_KEY}`,
        outputS3Uri: `s3://${bucketName}/stopped/`,
        roleArn,
      });
      expect(created.status, JSON.stringify(created.body)).toBe(HTTP_CREATED);
      const { job } = created.body as { job: BatchInferenceJobDto };

      // Act
      const stopped = await send(`/bedrock/batch-inference-jobs/${job.id}/stop`, 'POST');

      // Assert
      expect(stopped.status).toBe(HTTP_NO_CONTENT);
      const after = await waitForJob(job.id, (status) => status === 'Stopped');
      expect(['Stopping', 'Stopped']).toContain(after.status);
      expect(after.timeoutHours).toBeNull();
    },
    JOB_TIMEOUT_MS + POLL_INTERVAL_MS * 10,
  );

  it(
    'should purchase, tag and delete Provisioned Throughput',
    async () => {
      // Arrange
      const path = '/bedrock/provisioned-throughputs';
      const purchase = {
        name: uniqueName('lc-br-throughput'),
        modelId: PROVISIONED_MODEL_ID,
        modelUnits: 1,
        commitmentTerm: 'OneMonth',
        tags: { team: 'lc' },
      };

      // Act
      const created = await send(path, 'POST', purchase);
      expect(created.status, JSON.stringify(created.body)).toBe(HTTP_CREATED);
      const { provisionedThroughput } = created.body as {
        provisionedThroughput: ProvisionedThroughputDto;
      };
      createdThroughputArns.push(provisionedThroughput.arn);
      const itemPath = `${path}/${encodeURIComponent(provisionedThroughput.arn)}`;
      const duplicate = await send(path, 'POST', purchase);
      const listed = await send(path);
      await send(`${itemPath}/tags`, 'PUT', { tags: { env: 'test' }, loaded: { team: 'lc' } });
      const tags = await send(`${itemPath}/tags`);
      const deleted = await send(itemPath, 'DELETE');
      const gone = await send(itemPath);

      // Assert
      expect(provisionedThroughput).toMatchObject({
        name: purchase.name,
        modelUnits: 1,
        commitmentTerm: 'OneMonth',
        failureMessage: null,
      });
      expect(provisionedThroughput.modelArn).toMatch(new RegExp(`/${PROVISIONED_MODEL_ID}$`));
      expect(provisionedThroughput.commitmentEndsAt).not.toBeNull();
      expect(duplicate.status).toBeGreaterThanOrEqual(HTTP_BAD_REQUEST);
      const { provisionedThroughputs } = listed.body as {
        provisionedThroughputs: ProvisionedThroughputDto[];
      };
      expect(provisionedThroughputs.map(({ arn }) => arn)).toContain(provisionedThroughput.arn);
      expect(tags.body).toEqual({ tags: { env: 'test' } });
      expect(deleted.status).toBe(HTTP_NO_CONTENT);
      expect(gone.status).toBe(HTTP_NOT_FOUND);
    },
    JOB_TIMEOUT_MS,
  );
});
