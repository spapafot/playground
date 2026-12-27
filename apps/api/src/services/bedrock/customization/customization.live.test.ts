import {
  GetModelInvocationLoggingConfigurationCommand,
  PutModelInvocationLoggingConfigurationCommand,
} from '@aws-sdk/client-bedrock';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import {
  createLiveBedrockContext,
  createLiveKmsKey,
  deleteLiveKmsKey,
} from '../bedrock-live-context.js';
import type {
  CustomizationJobDto,
  CustomizationJobSummaryDto,
  CustomModelDto,
  CustomModelSummaryDto,
} from './custom-models-service.js';
import type { DataRetentionDto } from './data-retention-service.js';
import type { InvocationLoggingDto, LogGroupDto } from './invocation-logging-service.js';
import type { ModelCopyJobDto } from './model-copy-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const BASE_MODEL_ID = 'amazon.nova-micro-v1:0';
const POLL_INTERVAL_MS = 500;
const JOB_TIMEOUT_MS = 30_000;
const FINAL_JOB_STATUSES = new Set(['Completed', 'Failed', 'Stopped']);
const TRAINING_KEY = 'train/data.jsonl';
const TRAINING_RECORDS = [1, 2]
  .map((index) =>
    JSON.stringify({
      schemaVersion: 'bedrock-conversation-2024',
      messages: [
        { role: 'user', content: [{ text: `Question ${index}` }] },
        { role: 'assistant', content: [{ text: `Answer ${index}` }] },
      ],
    }),
  )
  .join('\n');

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describeLive('Bedrock customization (live)', () => {
  const app = liveApp();
  const bucketName = uniqueName('lc-bedrock-customization');
  const roleName = uniqueName('lc-bedrock-customization-role');
  const logGroupName = `/${uniqueName('lc-bedrock-customization')}`;
  const createdModelArns: string[] = [];
  let roleArn = '';
  // Invocation logging is one setting for the whole account: put back what was there
  let loggingBefore: InvocationLoggingDto | null = null;

  async function send(path: string, method = 'GET', body?: unknown) {
    const response = await app.request(`/api${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
  }

  function jobPath(arn: string): string {
    return `/bedrock/customization-jobs/${encodeURIComponent(arn)}`;
  }

  function modelPath(arn: string): string {
    return `/bedrock/custom-models/${encodeURIComponent(arn)}`;
  }

  async function createJob(overrides: Record<string, unknown> = {}) {
    return send('/bedrock/customization-jobs', 'POST', {
      customizationType: 'FINE_TUNING',
      jobName: uniqueName('lc-bedrock-customization-job'),
      customModelName: uniqueName('lc-bedrock-customization-model'),
      baseModelIdentifier: BASE_MODEL_ID,
      roleArn,
      trainingDataS3Uri: `s3://${bucketName}/${TRAINING_KEY}`,
      outputDataS3Uri: `s3://${bucketName}/output/`,
      ...overrides,
    });
  }

  async function waitForJob(arn: string): Promise<CustomizationJobDto> {
    const deadline = Date.now() + JOB_TIMEOUT_MS;
    for (;;) {
      const response = await send(jobPath(arn));
      expect(response.status).toBe(200);
      const { job } = response.body as { job: CustomizationJobDto };
      if (FINAL_JOB_STATUSES.has(job.status ?? '') || Date.now() > deadline) return job;
      await sleep(POLL_INTERVAL_MS);
    }
  }

  async function waitForCopyJob(arn: string): Promise<ModelCopyJobDto | undefined> {
    const deadline = Date.now() + JOB_TIMEOUT_MS;
    for (;;) {
      const { body } = await send('/bedrock/model-copy-jobs');
      const job = (body as { copyJobs: ModelCopyJobDto[] }).copyJobs.find(
        (candidate) => candidate.arn === arn,
      );
      if (FINAL_JOB_STATUSES.has(job?.status ?? '') || Date.now() > deadline) return job;
      await sleep(POLL_INTERVAL_MS);
    }
  }

  beforeAll(async () => {
    const bucket = await send('/s3/buckets', 'POST', { name: bucketName });
    expect(bucket.status, JSON.stringify(bucket.body)).toBe(HTTP_CREATED);
    const upload = await app.request(
      `/api/s3/buckets/${bucketName}/object?key=${encodeURIComponent(TRAINING_KEY)}`,
      { method: 'PUT', headers: { 'Content-Type': 'application/jsonl' }, body: TRAINING_RECORDS },
    );
    expect(upload.status).toBe(HTTP_CREATED);
    const role = await send('/bedrock/service-roles', 'POST', { roleName });
    expect(role.status, JSON.stringify(role.body)).toBe(HTTP_CREATED);
    roleArn = (role.body as { role: { arn: string } }).role.arn;
    const logGroup = await send('/cloudwatch/log-groups', 'POST', { name: logGroupName });
    expect(logGroup.status, JSON.stringify(logGroup.body)).toBe(HTTP_CREATED);
    const logging = await send('/bedrock/invocation-logging');
    loggingBefore = (logging.body as { loggingConfig: InvocationLoggingDto | null }).loggingConfig;
  });

  afterAll(async () => {
    for (const arn of createdModelArns) await send(modelPath(arn), 'DELETE');
    if (loggingBefore) await send('/bedrock/invocation-logging', 'PUT', loggingBefore);
    else await send('/bedrock/invocation-logging', 'DELETE');
    await send(`/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`, 'DELETE');
    await send(`/s3/buckets/${bucketName}/empty`, 'POST');
    await send(`/s3/buckets/${bucketName}`, 'DELETE');
    await send(`/iam/roles/${roleName}`, 'DELETE');
  });

  it(
    'should run a fine-tuning job to a custom model, list both and delete the model',
    async () => {
      // Arrange
      const validationDataS3Uri = `s3://${bucketName}/${TRAINING_KEY}`;

      // Act
      const created = await createJob({
        validationDataS3Uri,
        hyperParameters: { epochCount: '2', batchSize: '1', learningRate: '0.00001' },
      });

      // Assert
      expect(created.status, JSON.stringify(created.body)).toBe(HTTP_CREATED);
      const { job } = created.body as { job: CustomizationJobDto };
      expect(job).toMatchObject({
        customizationType: 'FINE_TUNING',
        baseModelId: BASE_MODEL_ID,
        roleArn,
        validationDataS3Uris: [validationDataS3Uri],
        hyperParameters: { epochCount: '2', batchSize: '1', learningRate: '0.00001' },
      });
      const finished = await waitForJob(job.arn);
      expect(finished.status).toBe('Completed');
      const modelArn = finished.customModelArn ?? '';
      createdModelArns.push(modelArn);

      const jobs = (await send('/bedrock/customization-jobs')).body as {
        jobs: CustomizationJobSummaryDto[];
      };
      expect(jobs.jobs.find((candidate) => candidate.arn === job.arn)).toMatchObject({
        status: 'Completed',
        customModelArn: modelArn,
        customModelName: job.customModelName,
      });
      const models = (await send('/bedrock/custom-models')).body as {
        customModels: CustomModelSummaryDto[];
      };
      expect(models.customModels.find((candidate) => candidate.arn === modelArn)).toMatchObject({
        name: job.customModelName,
        status: 'Active',
        baseModelId: BASE_MODEL_ID,
      });
      const model = await send(modelPath(modelArn));
      expect(model.status).toBe(200);
      expect((model.body as { customModel: CustomModelDto }).customModel).toMatchObject({
        jobArn: job.arn,
        trainingDataS3Uri: `s3://${bucketName}/${TRAINING_KEY}`,
        hyperParameters: { epochCount: '2' },
      });

      expect((await send(modelPath(modelArn), 'DELETE')).status).toBe(HTTP_NO_CONTENT);
      createdModelArns.splice(createdModelArns.indexOf(modelArn), 1);
      expect((await send(modelPath(modelArn))).status).toBe(HTTP_NOT_FOUND);
      expect((await send(jobPath(job.arn))).status).toBe(200);
    },
    JOB_TIMEOUT_MS + POLL_INTERVAL_MS * 10,
  );

  it(
    'should keep the key and the network of a job, and the key on its model',
    async () => {
      // Arrange
      const keyId = await createLiveKmsKey(app, uniqueName('lc-br-customization'));
      try {
        const { vpcs } = (await send('/ec2/network/vpcs')).body as { vpcs: { vpcId: string }[] };
        const { subnets } = (await send('/ec2/network/subnets')).body as {
          subnets: { subnetId: string; vpcId: string }[];
        };
        const { securityGroups } = (await send('/ec2/network/security-groups')).body as {
          securityGroups: { groupId: string; vpcId: string }[];
        };
        const vpcId = vpcs[0]?.vpcId;
        const vpc = {
          subnetIds: subnets.filter((subnet) => subnet.vpcId === vpcId).map((s) => s.subnetId),
          securityGroupIds: securityGroups
            .filter((group) => group.vpcId === vpcId)
            .slice(0, 1)
            .map((group) => group.groupId),
        };
        const kmsKeyArn = `arn:aws:kms:us-east-1:000000000000:key/${keyId}`;

        // Act
        const created = await createJob({ kmsKeyArn, vpc });
        expect(created.status, JSON.stringify(created.body)).toBe(HTTP_CREATED);
        const { job } = created.body as { job: CustomizationJobDto };
        const modelArn = (await waitForJob(job.arn)).customModelArn ?? '';
        createdModelArns.push(modelArn);

        // Assert
        expect(job).toMatchObject({ kmsKeyArn, vpc });
        const model = await send(modelPath(modelArn));
        expect((model.body as { customModel: CustomModelDto }).customModel.kmsKeyArn).toBe(
          kmsKeyArn,
        );
      } finally {
        await deleteLiveKmsKey(app, keyId);
      }
    },
    JOB_TIMEOUT_MS + POLL_INTERVAL_MS * 10,
  );

  it.each([
    [
      'a dataset',
      { s3Uri: 's3://lc-br-logs/prompts.jsonl' },
      { trainingDataS3Uri: 's3://lc-br-logs/prompts.jsonl', invocationLogs: null },
    ],
    [
      'invocation logs',
      {
        invocationLogs: {
          s3Uri: 's3://lc-br-logs/logs/',
          usesResponses: true,
          metadataFilters: [
            { key: 'department', condition: 'equals', value: 'HR' },
            { key: 'team', condition: 'notEquals', value: 'lab' },
          ],
        },
      },
      {
        trainingDataS3Uri: null,
        invocationLogs: {
          s3Uri: 's3://lc-br-logs/logs/',
          usesResponses: true,
          matchesAnyFilter: false,
          metadataFilters: [
            { key: 'department', condition: 'equals', value: 'HR' },
            { key: 'team', condition: 'notEquals', value: 'lab' },
          ],
        },
      },
    ],
  ])(
    'should distill a model from %s and keep its teacher',
    async (_source, trainingData, expected) => {
      const teacherModelIdentifier = 'amazon.nova-pro-v1:0';

      const created = await createJob({
        customizationType: 'DISTILLATION',
        teacherModelIdentifier,
        maxResponseLength: 2048,
        trainingData,
      });

      expect(created.status, JSON.stringify(created.body)).toBe(HTTP_CREATED);
      const finished = await waitForJob((created.body as { job: CustomizationJobDto }).job.arn);
      createdModelArns.push(finished.customModelArn ?? '');
      expect(finished).toMatchObject({
        status: 'Completed',
        customizationType: 'DISTILLATION',
        distillation: { teacherModelIdentifier, maxResponseLength: 2048 },
        ...expected,
      });
      const model = await send(modelPath(finished.customModelArn ?? ''));
      expect((model.body as { customModel: CustomModelDto }).customModel).toMatchObject({
        customizationType: 'DISTILLATION',
        distillation: { teacherModelIdentifier },
        ...expected,
      });
    },
    JOB_TIMEOUT_MS + POLL_INTERVAL_MS * 10,
  );

  it(
    'should copy a custom model, name its source and keep the copy when the source is deleted',
    async () => {
      // Arrange
      const created = await createJob();
      expect(created.status, JSON.stringify(created.body)).toBe(HTTP_CREATED);
      const { arn: jobArn } = (created.body as { job: CustomizationJobDto }).job;
      const sourceArn = (await waitForJob(jobArn)).customModelArn ?? '';
      createdModelArns.push(sourceArn);
      const targetModelName = uniqueName('lc-bedrock-customization-copy');

      // Act
      const copy = await send(`${modelPath(sourceArn)}/copy`, 'POST', { targetModelName });
      expect(copy.status, JSON.stringify(copy.body)).toBe(HTTP_CREATED);
      const { copyJob } = copy.body as { copyJob: ModelCopyJobDto };
      createdModelArns.push(copyJob.targetModelArn ?? '');
      const finished = await waitForCopyJob(copyJob.arn);

      // Assert
      expect(finished).toMatchObject({ status: 'Completed', sourceModelArn: sourceArn });
      expect((await send(modelPath(sourceArn), 'DELETE')).status).toBe(HTTP_NO_CONTENT);
      const model = await send(modelPath(copyJob.targetModelArn ?? ''));
      expect((model.body as { customModel: CustomModelDto }).customModel).toMatchObject({
        name: targetModelName,
        baseModelId: BASE_MODEL_ID,
        copiedFromArn: sourceArn,
        jobArn: null,
      });
    },
    JOB_TIMEOUT_MS * 2,
  );

  it(
    'should answer 409 for a job name in use and 400 for stopping a finished job',
    async () => {
      // Arrange
      const jobName = uniqueName('lc-bedrock-customization-dup');
      const created = await createJob({ jobName });
      expect(created.status, JSON.stringify(created.body)).toBe(HTTP_CREATED);
      const { job } = created.body as { job: CustomizationJobDto };
      const finished = await waitForJob(job.arn);
      if (finished.customModelArn) createdModelArns.push(finished.customModelArn);

      // Act
      const duplicate = await createJob({ jobName });
      const stop = await send(`${jobPath(job.arn)}/stop`, 'POST');

      // Assert
      expect(duplicate.status).toBe(HTTP_CONFLICT);
      expect(stop.status).toBe(HTTP_BAD_REQUEST);
      expect(JSON.stringify(stop.body)).toContain('no longer active');
    },
    JOB_TIMEOUT_MS + POLL_INTERVAL_MS * 10,
  );

  it('should refuse a base model that cannot be fine-tuned', async () => {
    // Act
    const response = await createJob({
      // An active model that lists no customization (release 1.0.1111 dropped Claude 3 Haiku)
      baseModelIdentifier: 'anthropic.claude-haiku-4-5-20251001-v1:0',
    });

    // Assert
    expect(response.status).toBe(HTTP_BAD_REQUEST);
  });

  it('should save and read every data retention mode of the account', async () => {
    // Arrange: one setting for the whole account, so put back what was there
    const read = async () =>
      ((await send('/bedrock/data-retention')).body as { dataRetention: DataRetentionDto })
        .dataRetention.mode;
    const before = await read();

    // Act
    const modes: (string | null)[] = [];
    for (const mode of ['inherit', 'provider_data_share', 'aws_review', 'none', 'default']) {
      const saved = await send('/bedrock/data-retention', 'PUT', { mode });
      expect(saved.status, JSON.stringify(saved.body)).toBe(HTTP_NO_CONTENT);
      modes.push(await read());
    }
    await send('/bedrock/data-retention', 'PUT', { mode: before });

    // Assert
    expect(modes).toEqual(['inherit', 'provider_data_share', 'aws_review', 'none', 'default']);
    expect(await read()).toBe(before);
  });

  it('should save, read and turn off model invocation logging', async () => {
    // Arrange
    const logGroups = (await send('/bedrock/invocation-logging/log-groups')).body as {
      logGroups: LogGroupDto[];
    };
    expect(logGroups.logGroups.map((logGroup) => logGroup.name)).toContain(logGroupName);
    const config: InvocationLoggingDto = {
      s3Uri: `s3://${bucketName}/invocations`,
      cloudWatch: { logGroupName, roleArn, largeDataS3Uri: `s3://${bucketName}/large` },
      dataTypes: { text: true, image: false, embedding: true, video: false, audio: false },
    };

    // Act
    const saved = await send('/bedrock/invocation-logging', 'PUT', config);

    // Assert
    expect(saved.status, JSON.stringify(saved.body)).toBe(HTTP_NO_CONTENT);
    expect((await send('/bedrock/invocation-logging')).body).toEqual({ loggingConfig: config });
    const missingGroup = await send('/bedrock/invocation-logging', 'PUT', {
      ...config,
      cloudWatch: { ...config.cloudWatch, logGroupName: `${logGroupName}-missing` },
    });
    expect(missingGroup.status).toBe(HTTP_BAD_REQUEST);
    expect((await send('/bedrock/invocation-logging', 'DELETE')).status).toBe(HTTP_NO_CONTENT);
    expect((await send('/bedrock/invocation-logging')).body).toEqual({ loggingConfig: null });
  });

  it('should keep the prefix and the data types that the form was not opened with', async () => {
    // Arrange
    const { bedrock } = createLiveBedrockContext();
    const opened: InvocationLoggingDto = {
      s3Uri: `s3://${bucketName}/invocations/`,
      cloudWatch: null,
      dataTypes: { text: true, image: false, embedding: false, video: false, audio: false },
    };
    await bedrock().send(
      new PutModelInvocationLoggingConfigurationCommand({
        loggingConfig: {
          s3Config: { bucketName, keyPrefix: 'invocations/' },
          textDataDeliveryEnabled: true,
          imageDataDeliveryEnabled: false,
          embeddingDataDeliveryEnabled: false,
          videoDataDeliveryEnabled: false,
          audioDataDeliveryEnabled: true,
        },
      }),
    );

    // Act
    const saved = await send('/bedrock/invocation-logging', 'PUT', {
      ...opened,
      dataTypes: { ...opened.dataTypes, image: true },
      loaded: opened,
    });
    const { loggingConfig } = await bedrock().send(
      new GetModelInvocationLoggingConfigurationCommand({}),
    );
    await send('/bedrock/invocation-logging', 'DELETE');
    const stale = await send('/bedrock/invocation-logging', 'PUT', { ...opened, loaded: opened });
    const second = await send('/bedrock/invocation-logging', 'PUT', { ...opened, loaded: null });

    // Assert
    expect(saved.status, JSON.stringify(saved.body)).toBe(HTTP_NO_CONTENT);
    expect(loggingConfig?.s3Config).toEqual({ bucketName, keyPrefix: 'invocations/' });
    expect(loggingConfig).toMatchObject({
      textDataDeliveryEnabled: true,
      imageDataDeliveryEnabled: true,
      audioDataDeliveryEnabled: true,
    });
    expect(stale.status).toBe(HTTP_CONFLICT);
    expect(second.status).toBe(HTTP_NO_CONTENT);
  });
});
