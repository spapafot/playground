import {
  BedrockClient,
  ConflictException,
  CreateModelCopyJobCommand,
  CreateModelCustomizationJobCommand,
  DeleteCustomModelCommand,
  DeleteModelInvocationLoggingConfigurationCommand,
  GetAccountDataRetentionCommand,
  GetCustomModelCommand,
  GetModelCopyJobCommand,
  GetModelCustomizationJobCommand,
  GetModelInvocationLoggingConfigurationCommand,
  ListCustomModelsCommand,
  ListModelCopyJobsCommand,
  ListModelCustomizationJobsCommand,
  PutAccountDataRetentionCommand,
  PutModelInvocationLoggingConfigurationCommand,
  ResourceNotFoundException,
  StopModelCustomizationJobCommand,
  ValidationException,
} from '@aws-sdk/client-bedrock';
import { CloudWatchLogsClient, DescribeLogGroupsCommand } from '@aws-sdk/client-cloudwatch-logs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestBedrockContext, withApiErrors } from '../bedrock-test-context.js';
import { createCustomizationRoutes } from './routes.js';

const bedrockMock = mockClient(BedrockClient);
const logsMock = mockClient(CloudWatchLogsClient);
const routes = withApiErrors(createCustomizationRoutes(createTestBedrockContext()));

const BASE_MODEL_ID = 'amazon.nova-micro-v1:0';
const BASE_MODEL_ARN = `arn:aws:bedrock:us-east-1::foundation-model/${BASE_MODEL_ID}`;
const MODEL_ARN = `arn:aws:bedrock:us-east-1:000000000000:custom-model/${BASE_MODEL_ID}/000007aa1nj0`;
const JOB_ARN = `arn:aws:bedrock:us-east-1:000000000000:model-customization-job/${BASE_MODEL_ID}/000005aa1nj0`;
const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-bedrock-customization-role';
const CREATED_AT = new Date('2026-11-20T19:48:13.621Z');
const ENDED_AT = new Date('2026-11-20T19:48:14.121Z');

function notFound(message: string): ResourceNotFoundException {
  return new ResourceNotFoundException({ message, $metadata: { httpStatusCode: 404 } });
}

const COMPLETED_JOB = {
  jobArn: JOB_ARN,
  jobName: 'lc-job',
  outputModelName: 'lc-model',
  outputModelArn: MODEL_ARN,
  roleArn: ROLE_ARN,
  status: 'Completed' as const,
  creationTime: CREATED_AT,
  lastModifiedTime: ENDED_AT,
  endTime: ENDED_AT,
  baseModelArn: BASE_MODEL_ARN,
  hyperParameters: { epochCount: '2', learningRate: '0.00001' },
  trainingDataConfig: { s3Uri: 's3://lc-bucket/train/data.jsonl' },
  validationDataConfig: { validators: [{ s3Uri: 's3://lc-bucket/validation/data.jsonl' }] },
  outputDataConfig: { s3Uri: 's3://lc-bucket/output/' },
  customizationType: 'FINE_TUNING' as const,
};

beforeEach(() => {
  bedrockMock.reset();
  logsMock.reset();
});

describe('Bedrock customization routes', () => {
  describe('custom models', () => {
    it('should list every page of custom models newest first with their base model id', async () => {
      // Arrange
      bedrockMock
        .on(ListCustomModelsCommand)
        .resolvesOnce({
          modelSummaries: [
            {
              modelArn: MODEL_ARN,
              modelName: 'lc-model',
              creationTime: ENDED_AT,
              baseModelArn: BASE_MODEL_ARN,
              baseModelName: BASE_MODEL_ID,
              customizationType: 'FINE_TUNING',
              ownerAccountId: '000000000000',
              modelStatus: 'Active',
            },
          ],
          nextToken: 'page-2',
        })
        .resolvesOnce({ modelSummaries: [] });

      // Act
      const response = await callRoute(routes, '/custom-models');

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          customModels: [
            {
              arn: MODEL_ARN,
              name: 'lc-model',
              status: 'Active',
              baseModelArn: BASE_MODEL_ARN,
              baseModelId: BASE_MODEL_ID,
              copiedFromArn: null,
              customizationType: 'FINE_TUNING',
              creationTime: ENDED_AT.toISOString(),
            },
          ],
        },
      });
      expect(
        bedrockMock.commandCalls(ListCustomModelsCommand).map((call) => call.args[0].input),
      ).toEqual([
        { sortBy: 'CreationTime', sortOrder: 'Descending', nextToken: undefined },
        { sortBy: 'CreationTime', sortOrder: 'Descending', nextToken: 'page-2' },
      ]);
    });

    it('should get a custom model by its URL-encoded ARN with its data and hyperparameters', async () => {
      // Arrange
      bedrockMock.on(GetCustomModelCommand).resolves({
        modelArn: MODEL_ARN,
        modelName: 'lc-model',
        jobName: 'lc-job',
        jobArn: JOB_ARN,
        baseModelArn: BASE_MODEL_ARN,
        customizationType: 'FINE_TUNING',
        hyperParameters: { epochCount: '2' },
        trainingDataConfig: { s3Uri: 's3://lc-bucket/train/data.jsonl' },
        validationDataConfig: { validators: [{ s3Uri: 's3://lc-bucket/validation/data.jsonl' }] },
        outputDataConfig: { s3Uri: 's3://lc-bucket/output/' },
        creationTime: ENDED_AT,
        modelStatus: 'Active',
      });

      // Act
      const response = await callRoute(routes, `/custom-models/${encodeURIComponent(MODEL_ARN)}`);

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        customModel: {
          arn: MODEL_ARN,
          name: 'lc-model',
          status: 'Active',
          baseModelArn: BASE_MODEL_ARN,
          baseModelId: BASE_MODEL_ID,
          copiedFromArn: null,
          customizationType: 'FINE_TUNING',
          creationTime: ENDED_AT.toISOString(),
          jobArn: JOB_ARN,
          jobName: 'lc-job',
          hyperParameters: { epochCount: '2' },
          trainingDataS3Uri: 's3://lc-bucket/train/data.jsonl',
          invocationLogs: null,
          distillation: null,
          validationDataS3Uris: ['s3://lc-bucket/validation/data.jsonl'],
          outputDataS3Uri: 's3://lc-bucket/output/',
          kmsKeyArn: null,
          failureMessage: null,
        },
      });
      expect(bedrockMock.commandCalls(GetCustomModelCommand)[0]?.args[0].input).toEqual({
        modelIdentifier: MODEL_ARN,
      });
    });

    it('should answer 404 for a custom model the emulator does not know', async () => {
      // Arrange
      bedrockMock.on(GetCustomModelCommand).rejects(notFound('Custom model not found.'));

      // Act
      const response = await callRoute(routes, `/custom-models/${encodeURIComponent(MODEL_ARN)}`);

      // Assert
      expect(response).toEqual({
        status: 404,
        body: { error: { code: 'ResourceNotFoundException', message: 'Custom model not found.' } },
      });
    });

    it('should delete a custom model by its ARN and answer 204', async () => {
      // Arrange
      bedrockMock.on(DeleteCustomModelCommand).resolves({});

      // Act
      const response = await callRoute(
        routes,
        `/custom-models/${encodeURIComponent(MODEL_ARN)}`,
        'DELETE',
      );

      // Assert
      expect(response).toEqual({ status: 204, body: null });
      expect(bedrockMock.commandCalls(DeleteCustomModelCommand)[0]?.args[0].input).toEqual({
        modelIdentifier: MODEL_ARN,
      });
    });
  });

  describe('model copies', () => {
    const COPY_ARN = `arn:aws:bedrock:us-east-1:000000000000:custom-model/${BASE_MODEL_ID}/00000nf2wwnc`;
    const COPY_JOB_ARN = 'arn:aws:bedrock:us-east-1:000000000000:model-copy-job/000003f2wwnc';
    const COPY_JOB = {
      jobArn: COPY_JOB_ARN,
      status: 'InProgress' as const,
      creationTime: CREATED_AT,
      sourceAccountId: '000000000000',
      sourceModelArn: MODEL_ARN,
      sourceModelName: 'lc-model',
      targetModelArn: COPY_ARN,
      targetModelName: 'lc-copy',
    };
    const COPY_JOB_DTO = {
      arn: COPY_JOB_ARN,
      status: 'InProgress',
      sourceModelArn: MODEL_ARN,
      sourceModelName: 'lc-model',
      targetModelArn: COPY_ARN,
      targetModelName: 'lc-copy',
      failureMessage: null,
      creationTime: CREATED_AT.toISOString(),
    };

    it('should copy a custom model under a new name with its own key and answer 201', async () => {
      const kmsKeyArn =
        'arn:aws:kms:us-east-1:000000000000:key/11111111-2222-3333-4444-555555555555';
      bedrockMock.on(CreateModelCopyJobCommand).resolves({ jobArn: COPY_JOB_ARN });
      bedrockMock.on(GetModelCopyJobCommand).resolves(COPY_JOB);

      const response = await callRoute(
        routes,
        `/custom-models/${encodeURIComponent(MODEL_ARN)}/copy`,
        'POST',
        { targetModelName: 'lc-copy', kmsKeyArn },
      );

      expect(response).toEqual({ status: 201, body: { copyJob: COPY_JOB_DTO } });
      expect(bedrockMock.commandCalls(CreateModelCopyJobCommand)[0]?.args[0].input).toEqual({
        sourceModelArn: MODEL_ARN,
        targetModelName: 'lc-copy',
        modelKmsKeyId: kmsKeyArn,
      });
    });

    it('should list every page of copy jobs', async () => {
      bedrockMock
        .on(ListModelCopyJobsCommand)
        .resolvesOnce({ modelCopyJobSummaries: [COPY_JOB], nextToken: 'page-2' })
        .resolvesOnce({ modelCopyJobSummaries: [] });

      const { body } = await callRoute(routes, '/model-copy-jobs');

      expect(body).toEqual({ copyJobs: [COPY_JOB_DTO] });
      expect(bedrockMock.commandCalls(ListModelCopyJobsCommand)).toHaveLength(2);
    });

    it('should name the model a copy was made from and no customization job', async () => {
      bedrockMock.on(GetCustomModelCommand).resolves({
        modelArn: COPY_ARN,
        modelName: 'lc-copy',
        jobArn: COPY_JOB_ARN,
        baseModelArn: MODEL_ARN,
        creationTime: CREATED_AT,
        customizationType: 'IMPORTED',
      });

      const { body } = await callRoute(routes, `/custom-models/${encodeURIComponent(COPY_ARN)}`);

      expect(body).toMatchObject({
        customModel: { baseModelId: BASE_MODEL_ID, copiedFromArn: MODEL_ARN, jobArn: null },
      });
    });

    it('should refuse a name that Bedrock does not take', async () => {
      const path = `/custom-models/${encodeURIComponent(MODEL_ARN)}/copy`;

      const { status } = await callRoute(routes, path, 'POST', { targetModelName: 'two  spaces' });

      expect(status).toBe(400);
      expect(bedrockMock.commandCalls(CreateModelCopyJobCommand)).toHaveLength(0);
    });
  });

  describe('customization jobs', () => {
    const validJob = {
      jobName: 'lc-bedrock-customization-job',
      customModelName: 'lc-bedrock-customization-model',
      customizationType: 'FINE_TUNING',
      baseModelIdentifier: BASE_MODEL_ID,
      roleArn: ROLE_ARN,
      trainingDataS3Uri: 's3://lc-bucket/train/data.jsonl',
      outputDataS3Uri: 's3://lc-bucket/output/',
    };

    it('should list every page of jobs newest first with their custom model', async () => {
      // Arrange
      bedrockMock
        .on(ListModelCustomizationJobsCommand)
        .resolvesOnce({
          modelCustomizationJobSummaries: [
            {
              jobArn: JOB_ARN,
              baseModelArn: BASE_MODEL_ARN,
              jobName: 'lc-job',
              status: 'Completed',
              creationTime: CREATED_AT,
              lastModifiedTime: ENDED_AT,
              endTime: ENDED_AT,
              customModelArn: MODEL_ARN,
              customModelName: 'lc-model',
              customizationType: 'FINE_TUNING',
            },
          ],
          nextToken: 'next',
        })
        .resolvesOnce({ modelCustomizationJobSummaries: [] });

      // Act
      const response = await callRoute(routes, '/customization-jobs');

      // Assert
      expect(response.body).toEqual({
        jobs: [
          {
            arn: JOB_ARN,
            name: 'lc-job',
            status: 'Completed',
            customizationType: 'FINE_TUNING',
            baseModelArn: BASE_MODEL_ARN,
            baseModelId: BASE_MODEL_ID,
            customModelArn: MODEL_ARN,
            customModelName: 'lc-model',
            creationTime: CREATED_AT.toISOString(),
            lastModifiedTime: ENDED_AT.toISOString(),
            endTime: ENDED_AT.toISOString(),
          },
        ],
      });
      expect(bedrockMock.commandCalls(ListModelCustomizationJobsCommand)[1]?.args[0].input).toEqual(
        { sortBy: 'CreationTime', sortOrder: 'Descending', nextToken: 'next' },
      );
    });

    it('should get a job with its output model, role, data and hyperparameters', async () => {
      // Arrange
      bedrockMock.on(GetModelCustomizationJobCommand).resolves(COMPLETED_JOB);

      // Act
      const response = await callRoute(
        routes,
        `/customization-jobs/${encodeURIComponent(JOB_ARN)}`,
      );

      // Assert
      expect(response.body).toEqual({
        job: {
          arn: JOB_ARN,
          name: 'lc-job',
          status: 'Completed',
          customizationType: 'FINE_TUNING',
          baseModelArn: BASE_MODEL_ARN,
          baseModelId: BASE_MODEL_ID,
          customModelArn: MODEL_ARN,
          customModelName: 'lc-model',
          creationTime: CREATED_AT.toISOString(),
          lastModifiedTime: ENDED_AT.toISOString(),
          endTime: ENDED_AT.toISOString(),
          roleArn: ROLE_ARN,
          failureMessage: null,
          hyperParameters: { epochCount: '2', learningRate: '0.00001' },
          trainingDataS3Uri: 's3://lc-bucket/train/data.jsonl',
          invocationLogs: null,
          distillation: null,
          validationDataS3Uris: ['s3://lc-bucket/validation/data.jsonl'],
          outputDataS3Uri: 's3://lc-bucket/output/',
          kmsKeyArn: null,
          vpc: null,
        },
      });
      expect(bedrockMock.commandCalls(GetModelCustomizationJobCommand)[0]?.args[0].input).toEqual({
        jobIdentifier: JOB_ARN,
      });
    });

    it('should create a fine-tuning job, answer 201 with it and send no validation data when none is given', async () => {
      // Arrange
      bedrockMock.on(CreateModelCustomizationJobCommand).resolves({ jobArn: JOB_ARN });
      bedrockMock
        .on(GetModelCustomizationJobCommand)
        .resolves({ ...COMPLETED_JOB, status: 'InProgress', endTime: undefined });

      // Act
      const response = await callRoute(routes, '/customization-jobs', 'POST', {
        ...validJob,
        hyperParameters: { epochCount: '2', batchSize: '1' },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({ job: { arn: JOB_ARN, status: 'InProgress' } });
      expect(
        bedrockMock.commandCalls(CreateModelCustomizationJobCommand)[0]?.args[0].input,
      ).toEqual({
        jobName: validJob.jobName,
        customModelName: validJob.customModelName,
        roleArn: ROLE_ARN,
        baseModelIdentifier: BASE_MODEL_ID,
        customizationType: 'FINE_TUNING',
        trainingDataConfig: { s3Uri: validJob.trainingDataS3Uri },
        validationDataConfig: undefined,
        outputDataConfig: { s3Uri: validJob.outputDataS3Uri },
        hyperParameters: { epochCount: '2', batchSize: '1' },
      });
      expect(bedrockMock.commandCalls(GetModelCustomizationJobCommand)[0]?.args[0].input).toEqual({
        jobIdentifier: JOB_ARN,
      });
    });

    it('should send the key of the model and the network of the job, and answer both', async () => {
      const kmsKeyArn =
        'arn:aws:kms:us-east-1:000000000000:key/11111111-2222-3333-4444-555555555555';
      const vpc = { subnetIds: ['subnet-0a1'], securityGroupIds: ['sg-0a1'] };
      bedrockMock.on(CreateModelCustomizationJobCommand).resolves({ jobArn: JOB_ARN });
      bedrockMock
        .on(GetModelCustomizationJobCommand)
        .resolves({ ...COMPLETED_JOB, outputModelKmsKeyArn: kmsKeyArn, vpcConfig: vpc });

      const response = await callRoute(routes, '/customization-jobs', 'POST', {
        ...validJob,
        kmsKeyArn,
        vpc,
      });

      expect(response.body).toMatchObject({ job: { kmsKeyArn, vpc } });
      expect(
        bedrockMock.commandCalls(CreateModelCustomizationJobCommand)[0]?.args[0].input,
      ).toMatchObject({ customModelKmsKeyId: kmsKeyArn, vpcConfig: vpc });
    });

    it('should send the teacher and the invocation logs of a distillation job, and answer both', async () => {
      const customizationConfig = {
        distillationConfig: {
          teacherModelConfig: {
            teacherModelIdentifier: 'amazon.nova-pro-v1:0',
            maxResponseLengthForInference: 2048,
          },
        },
      };
      const trainingDataConfig = {
        invocationLogsConfig: {
          usePromptResponse: true,
          invocationLogSource: { s3Uri: 's3://lc-bucket/logs/' },
          requestMetadataFilters: { equals: { department: 'HR' } },
        },
      };
      const invocationLogs = {
        s3Uri: 's3://lc-bucket/logs/',
        usesResponses: true,
        metadataFilters: [{ key: 'department', condition: 'equals', value: 'HR' }],
      };
      bedrockMock.on(CreateModelCustomizationJobCommand).resolves({ jobArn: JOB_ARN });
      bedrockMock.on(GetModelCustomizationJobCommand).resolves({
        ...COMPLETED_JOB,
        customizationType: 'DISTILLATION',
        customizationConfig,
        trainingDataConfig,
      });

      const response = await callRoute(routes, '/customization-jobs', 'POST', {
        ...validJob,
        customizationType: 'DISTILLATION',
        teacherModelIdentifier: 'amazon.nova-pro-v1:0',
        maxResponseLength: 2048,
        trainingData: { invocationLogs },
      });

      expect(response).toMatchObject({
        status: 201,
        body: {
          job: {
            trainingDataS3Uri: null,
            invocationLogs: { ...invocationLogs, matchesAnyFilter: false },
            distillation: {
              teacherModelIdentifier: 'amazon.nova-pro-v1:0',
              maxResponseLength: 2048,
            },
          },
        },
      });
      const [call] = bedrockMock.commandCalls(CreateModelCustomizationJobCommand);
      expect(call?.args[0].input).toMatchObject({
        customizationType: 'DISTILLATION',
        customizationConfig,
        trainingDataConfig,
      });
      expect(call?.args[0].input).not.toHaveProperty('hyperParameters');
    });

    it('should refuse a distillation job with both a dataset and invocation logs', async () => {
      const { status } = await callRoute(routes, '/customization-jobs', 'POST', {
        ...validJob,
        customizationType: 'DISTILLATION',
        teacherModelIdentifier: 'amazon.nova-pro-v1:0',
        maxResponseLength: 2048,
        trainingData: {
          s3Uri: 's3://lc-bucket/train/data.jsonl',
          invocationLogs: {
            s3Uri: 's3://lc-bucket/logs/',
            usesResponses: false,
            metadataFilters: [],
          },
        },
      });

      expect(status).toBe(400);
    });

    it('should refuse a network without security groups', async () => {
      const { status } = await callRoute(routes, '/customization-jobs', 'POST', {
        ...validJob,
        vpc: { subnetIds: ['subnet-0a1'], securityGroupIds: [] },
      });

      expect(status).toBe(400);
      expect(bedrockMock.commandCalls(CreateModelCustomizationJobCommand)).toHaveLength(0);
    });

    it('should send the validation data as one validator', async () => {
      // Arrange
      bedrockMock.on(CreateModelCustomizationJobCommand).resolves({ jobArn: JOB_ARN });
      bedrockMock.on(GetModelCustomizationJobCommand).resolves(COMPLETED_JOB);

      // Act
      await callRoute(routes, '/customization-jobs', 'POST', {
        ...validJob,
        validationDataS3Uri: 's3://lc-bucket/validation/data.jsonl',
      });

      // Assert
      const input = bedrockMock.commandCalls(CreateModelCustomizationJobCommand)[0]?.args[0].input;
      expect(input?.validationDataConfig).toEqual({
        validators: [{ s3Uri: 's3://lc-bucket/validation/data.jsonl' }],
      });
      expect(input?.hyperParameters).toEqual({});
    });

    it.each<[Record<string, unknown>, string]>([
      [{ jobName: 'lc_job' }, 'an underscore in the job name'],
      [{ jobName: '-job' }, 'a job name that starts with a hyphen'],
      [{ jobName: 'j'.repeat(64) }, 'a 64-character job name'],
      [{ customModelName: 'lc--model' }, 'two separators in a row in the model name'],
      [{ customModelName: 'lc.model' }, 'a period in the model name'],
      [{ baseModelIdentifier: '' }, 'no base model'],
      [{ roleArn: 'lc-role' }, 'a role name instead of an ARN'],
      [{ trainingDataS3Uri: 'https://bucket/train.jsonl' }, 'training data that is not an S3 URI'],
      [{ validationDataS3Uri: 'bucket/validation.jsonl' }, 'validation data without s3://'],
      [{ hyperParameters: { epochCount: '' } }, 'an empty hyperparameter value'],
      [{ hyperParameters: { 'epoch count': '2' } }, 'a hyperparameter name with a space'],
    ])('should refuse %j (%s)', async (changes) => {
      // Act
      const response = await callRoute(routes, '/customization-jobs', 'POST', {
        ...validJob,
        ...changes,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(bedrockMock.commandCalls(CreateModelCustomizationJobCommand)).toHaveLength(0);
    });

    it('should not report a created job as refused when it can not be read afterwards', async () => {
      // Arrange: a 4xx would make the form delete the new role that the job uses
      bedrockMock.on(CreateModelCustomizationJobCommand).resolves({ jobArn: JOB_ARN });
      bedrockMock.on(GetModelCustomizationJobCommand).rejects(
        new ResourceNotFoundException({
          message: 'No such job.',
          $metadata: { httpStatusCode: 404 },
        }),
      );

      // Act
      const response = await callRoute(routes, '/customization-jobs', 'POST', validJob);

      // Assert
      expect(response.status).toBe(500);
      expect(response.body?.error).toMatchObject({
        message:
          'The customization job was created, but it could not be read afterwards: No such job.',
      });
    });

    it('should answer 409 for a job name that is already used', async () => {
      // Arrange
      bedrockMock.on(CreateModelCustomizationJobCommand).rejects(
        new ConflictException({
          message: 'a model customization job named lc-job already exists',
          $metadata: { httpStatusCode: 400 },
        }),
      );

      // Act
      const response = await callRoute(routes, '/customization-jobs', 'POST', validJob);

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ error: { code: 'ConflictException' } });
    });

    it('should stop a job by its ARN and answer 204', async () => {
      // Arrange
      bedrockMock.on(StopModelCustomizationJobCommand).resolves({});

      // Act
      const response = await callRoute(
        routes,
        `/customization-jobs/${encodeURIComponent(JOB_ARN)}/stop`,
        'POST',
      );

      // Assert
      expect(response).toEqual({ status: 204, body: null });
      expect(bedrockMock.commandCalls(StopModelCustomizationJobCommand)[0]?.args[0].input).toEqual({
        jobIdentifier: JOB_ARN,
      });
    });

    it('should pass on the 400 the emulator answers for stopping a finished job', async () => {
      // Arrange
      bedrockMock.on(StopModelCustomizationJobCommand).rejects(
        new ValidationException({
          message: `model customization job ${JOB_ARN} is Completed and is no longer active`,
          $metadata: { httpStatusCode: 400 },
        }),
      );

      // Act
      const response = await callRoute(
        routes,
        `/customization-jobs/${encodeURIComponent(JOB_ARN)}/stop`,
        'POST',
      );

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { code: 'ValidationException' } });
    });
  });

  describe('data retention', () => {
    it('should answer the mode of the account', async () => {
      // Arrange
      bedrockMock
        .on(GetAccountDataRetentionCommand)
        .resolves({ mode: 'aws_review', updatedAt: CREATED_AT });

      // Act
      const response = await callRoute(routes, '/data-retention');

      // Assert
      expect(response).toEqual({
        status: 200,
        body: { dataRetention: { mode: 'aws_review' } },
      });
    });

    it('should save the chosen mode', async () => {
      // Arrange
      bedrockMock.on(PutAccountDataRetentionCommand).resolves({});

      // Act
      const response = await callRoute(routes, '/data-retention', 'PUT', { mode: 'none' });

      // Assert
      expect(response.status).toBe(204);
      const [save] = bedrockMock.commandCalls(PutAccountDataRetentionCommand);
      expect(save?.args[0].input).toEqual({ mode: 'none' });
    });

    it('should refuse a mode that Bedrock does not have', async () => {
      // Act
      const response = await callRoute(routes, '/data-retention', 'PUT', { mode: 'forever' });

      // Assert
      expect(response.status).toBe(400);
      expect(bedrockMock.commandCalls(PutAccountDataRetentionCommand)).toHaveLength(0);
    });
  });

  describe('model invocation logging', () => {
    const LOG_GROUP = '/lc-bedrock-customization/invocations';

    it('should answer a null configuration while logging is off', async () => {
      // Arrange
      bedrockMock.on(GetModelInvocationLoggingConfigurationCommand).resolves({});

      // Act
      const response = await callRoute(routes, '/invocation-logging');

      // Assert
      expect(response).toEqual({ status: 200, body: { loggingConfig: null } });
    });

    it('should answer the saved destinations as S3 URIs and the missing flags as off', async () => {
      // Arrange
      bedrockMock.on(GetModelInvocationLoggingConfigurationCommand).resolves({
        loggingConfig: {
          s3Config: { bucketName: 'lc-logs', keyPrefix: 'invocations' },
          cloudWatchConfig: {
            logGroupName: LOG_GROUP,
            roleArn: ROLE_ARN,
            largeDataDeliveryS3Config: { bucketName: 'lc-large' },
          },
          textDataDeliveryEnabled: true,
          embeddingDataDeliveryEnabled: true,
        },
      });

      // Act
      const response = await callRoute(routes, '/invocation-logging');

      // Assert
      expect(response.body).toEqual({
        loggingConfig: {
          s3Uri: 's3://lc-logs/invocations',
          cloudWatch: {
            logGroupName: LOG_GROUP,
            roleArn: ROLE_ARN,
            largeDataS3Uri: 's3://lc-large/',
          },
          dataTypes: { text: true, image: false, embedding: true, video: false, audio: false },
        },
      });
    });

    it('should save both destinations with the bucket and prefix of each S3 URI', async () => {
      // Arrange
      bedrockMock.on(GetModelInvocationLoggingConfigurationCommand).resolves({});
      bedrockMock.on(PutModelInvocationLoggingConfigurationCommand).resolves({});

      // Act
      const response = await callRoute(routes, '/invocation-logging', 'PUT', {
        s3Uri: 's3://lc-logs/invocations/',
        cloudWatch: {
          logGroupName: LOG_GROUP,
          roleArn: ROLE_ARN,
          largeDataS3Uri: 's3://lc-large',
        },
        dataTypes: { text: true, image: false, embedding: true, video: true },
      });

      // Assert
      expect(response).toEqual({ status: 204, body: null });
      expect(
        bedrockMock.commandCalls(PutModelInvocationLoggingConfigurationCommand)[0]?.args[0].input,
      ).toEqual({
        loggingConfig: {
          s3Config: { bucketName: 'lc-logs', keyPrefix: 'invocations' },
          cloudWatchConfig: {
            logGroupName: LOG_GROUP,
            roleArn: ROLE_ARN,
            largeDataDeliveryS3Config: { bucketName: 'lc-large' },
          },
          textDataDeliveryEnabled: true,
          imageDataDeliveryEnabled: false,
          embeddingDataDeliveryEnabled: true,
          videoDataDeliveryEnabled: true,
          audioDataDeliveryEnabled: false,
        },
      });
    });

    it('should save S3 only without a CloudWatch configuration', async () => {
      // Arrange
      bedrockMock.on(GetModelInvocationLoggingConfigurationCommand).resolves({});
      bedrockMock.on(PutModelInvocationLoggingConfigurationCommand).resolves({});

      // Act
      await callRoute(routes, '/invocation-logging', 'PUT', {
        s3Uri: 's3://lc-logs',
        cloudWatch: null,
        dataTypes: { text: true, image: true, embedding: true, video: true, audio: true },
      });

      // Assert
      const input = bedrockMock.commandCalls(PutModelInvocationLoggingConfigurationCommand)[0]
        ?.args[0].input;
      expect(input?.loggingConfig?.s3Config).toEqual({ bucketName: 'lc-logs' });
      expect(input?.loggingConfig?.cloudWatchConfig).toBeUndefined();
      expect(input?.loggingConfig?.audioDataDeliveryEnabled).toBe(true);
    });

    it.each<[Record<string, unknown>, string]>([
      [{ s3Uri: null, cloudWatch: null }, 'no destination'],
      [{ s3Uri: 'lc-logs/prefix' }, 'an S3 location without s3://'],
      [
        { cloudWatch: { logGroupName: LOG_GROUP, roleArn: 'lc-role', largeDataS3Uri: null } },
        'a role name instead of an ARN',
      ],
      [
        { cloudWatch: { logGroupName: 'bad group!', roleArn: ROLE_ARN, largeDataS3Uri: null } },
        'a log group name with a space',
      ],
    ])('should refuse %j (%s)', async (changes) => {
      // Act
      const response = await callRoute(routes, '/invocation-logging', 'PUT', {
        s3Uri: 's3://lc-logs/',
        cloudWatch: null,
        dataTypes: { text: true, image: true, embedding: true, video: true },
        ...changes,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(bedrockMock.commandCalls(PutModelInvocationLoggingConfigurationCommand)).toHaveLength(
        0,
      );
    });

    it('should pass on the 400 for a log group or role that does not exist', async () => {
      // Arrange
      bedrockMock.on(GetModelInvocationLoggingConfigurationCommand).resolves({});
      bedrockMock.on(PutModelInvocationLoggingConfigurationCommand).rejects(
        new ValidationException({
          message: `Failed to validate permissions for log group: ${LOG_GROUP}, with role: ${ROLE_ARN}.`,
          $metadata: { httpStatusCode: 400 },
        }),
      );

      // Act
      const response = await callRoute(routes, '/invocation-logging', 'PUT', {
        s3Uri: null,
        cloudWatch: { logGroupName: LOG_GROUP, roleArn: ROLE_ARN, largeDataS3Uri: null },
        dataTypes: { text: true, image: true, embedding: true, video: true },
      });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { code: 'ValidationException' } });
    });

    describe('PUT with the settings the form was opened with', () => {
      const STORED = {
        s3Config: { bucketName: 'lc-logs', keyPrefix: 'invocations/' },
        cloudWatchConfig: { logGroupName: LOG_GROUP, roleArn: ROLE_ARN },
        textDataDeliveryEnabled: true,
        audioDataDeliveryEnabled: true,
      };
      const LOADED = {
        s3Uri: 's3://lc-logs/invocations/',
        cloudWatch: { logGroupName: LOG_GROUP, roleArn: ROLE_ARN, largeDataS3Uri: null },
        dataTypes: { text: true, image: false, embedding: false, video: false, audio: false },
      };

      async function putLogging(stored: typeof STORED | undefined, body: unknown) {
        bedrockMock
          .on(GetModelInvocationLoggingConfigurationCommand)
          .resolves({ loggingConfig: stored });
        bedrockMock.on(PutModelInvocationLoggingConfigurationCommand).resolves({});
        const response = await callRoute(routes, '/invocation-logging', 'PUT', body);
        const [save] = bedrockMock.commandCalls(PutModelInvocationLoggingConfigurationCommand);
        return { response, saved: save?.args[0].input.loggingConfig };
      }

      it('should keep what was changed meanwhile and the prefix as it is stored', async () => {
        // Act: audio was turned on after the form was opened
        const { response, saved } = await putLogging(STORED, {
          ...LOADED,
          dataTypes: { ...LOADED.dataTypes, image: true },
          loaded: LOADED,
        });

        // Assert
        expect(response.status).toBe(204);
        expect(saved).toEqual({
          s3Config: STORED.s3Config,
          cloudWatchConfig: { ...STORED.cloudWatchConfig, largeDataDeliveryS3Config: undefined },
          textDataDeliveryEnabled: true,
          imageDataDeliveryEnabled: true,
          embeddingDataDeliveryEnabled: false,
          videoDataDeliveryEnabled: false,
          audioDataDeliveryEnabled: true,
        });
      });

      it.each([
        ['turned off', undefined, LOADED],
        ['turned on', STORED, null],
      ])('should refuse a save when logging was %s meanwhile', async (_change, stored, loaded) => {
        // Act
        const { response, saved } = await putLogging(stored, { ...LOADED, loaded });

        // Assert
        expect(response.status).toBe(409);
        expect(response.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
        expect(saved).toBeUndefined();
      });

      it('should refuse a log group for a role that was changed meanwhile', async () => {
        // Act
        const { response } = await putLogging(STORED, {
          ...LOADED,
          cloudWatch: { ...LOADED.cloudWatch, logGroupName: '/lc-other' },
          loaded: {
            ...LOADED,
            cloudWatch: { ...LOADED.cloudWatch, roleArn: `${ROLE_ARN}-older` },
          },
        });

        // Assert
        expect(response.status).toBe(409);
      });

      it('should refuse an S3 location for one that was removed meanwhile', async () => {
        // Act
        const { response, saved } = await putLogging(
          { ...STORED, s3Config: undefined } as unknown as typeof STORED,
          { ...LOADED, s3Uri: 's3://lc-other/', loaded: LOADED },
        );

        // Assert
        expect(response.status).toBe(409);
        expect(saved).toBeUndefined();
      });

      it('should refuse a save that would leave no destination', async () => {
        // Act: the S3 location was removed meanwhile, and the user removes CloudWatch Logs
        const { response } = await putLogging(
          { ...STORED, s3Config: undefined } as unknown as typeof STORED,
          { ...LOADED, cloudWatch: null, loaded: LOADED },
        );

        // Assert
        expect(response.status).toBe(409);
      });
    });

    it('should turn logging off and answer 204', async () => {
      // Arrange
      bedrockMock.on(DeleteModelInvocationLoggingConfigurationCommand).resolves({});

      // Act
      const response = await callRoute(routes, '/invocation-logging', 'DELETE');

      // Assert
      expect(response).toEqual({ status: 204, body: null });
      expect(
        bedrockMock.commandCalls(DeleteModelInvocationLoggingConfigurationCommand),
      ).toHaveLength(1);
    });

    it('should list every page of log groups for the picker', async () => {
      // Arrange
      logsMock
        .on(DescribeLogGroupsCommand)
        .resolvesOnce({
          logGroups: [
            {
              logGroupName: LOG_GROUP,
              logGroupArn: `arn:aws:logs:us-east-1:000000000000:log-group:${LOG_GROUP}`,
              creationTime: CREATED_AT.getTime(),
            },
          ],
          nextToken: 'more',
        })
        .resolvesOnce({ logGroups: [{ logGroupName: '/lc/other' }] });

      // Act
      const response = await callRoute(routes, '/invocation-logging/log-groups');

      // Assert
      expect(response.body).toEqual({
        logGroups: [
          {
            name: LOG_GROUP,
            arn: `arn:aws:logs:us-east-1:000000000000:log-group:${LOG_GROUP}`,
            creationTime: CREATED_AT.toISOString(),
          },
          { name: '/lc/other', arn: null, creationTime: null },
        ],
      });
      expect(logsMock.commandCalls(DescribeLogGroupsCommand)[1]?.args[0].input).toEqual({
        nextToken: 'more',
      });
    });
  });
});
