import {
  BedrockClient,
  CreateInferenceProfileCommand,
  CreateModelInvocationJobCommand,
  CreatePromptRouterCommand,
  CreateProvisionedModelThroughputCommand,
  DeleteInferenceProfileCommand,
  DeletePromptRouterCommand,
  DeleteProvisionedModelThroughputCommand,
  GetInferenceProfileCommand,
  GetModelInvocationJobCommand,
  type GetModelInvocationJobCommandOutput,
  GetPromptRouterCommand,
  GetProvisionedModelThroughputCommand,
  ListInferenceProfilesCommand,
  ListModelInvocationJobsCommand,
  ListPromptRoutersCommand,
  ListProvisionedModelThroughputsCommand,
  ListTagsForResourceCommand,
  ResourceNotFoundException,
  StopModelInvocationJobCommand,
  TagResourceCommand,
  UntagResourceCommand,
  ValidationException,
} from '@aws-sdk/client-bedrock';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestBedrockContext, withApiErrors } from '../bedrock-test-context.js';
import { createInferenceRoutes } from './routes.js';

const bedrockMock = mockClient(BedrockClient);
const routes = withApiErrors(createInferenceRoutes(createTestBedrockContext()));

const HAIKU_ID = 'anthropic.claude-3-haiku-20240307-v1:0';
const HAIKU_EAST = `arn:aws:bedrock:us-east-1::foundation-model/${HAIKU_ID}`;
const HAIKU_WEST = `arn:aws:bedrock:us-west-2::foundation-model/${HAIKU_ID}`;
const SYSTEM_PROFILE_ID = `us.${HAIKU_ID}`;
const SYSTEM_PROFILE_ARN = `arn:aws:bedrock:us-east-1:000000000000:inference-profile/${SYSTEM_PROFILE_ID}`;
const SONNET_PROFILE_ARN =
  'arn:aws:bedrock:us-east-1:000000000000:inference-profile/us.anthropic.claude-3-5-sonnet-20240620-v1:0';
const APP_PROFILE_ID = '000009eecwqu';
const APP_PROFILE_ARN = `arn:aws:bedrock:us-east-1:000000000000:application-inference-profile/${APP_PROFILE_ID}`;
const ROUTER_ARN = 'arn:aws:bedrock:us-east-1:000000000000:default-prompt-router/0000059deacz';
const JOB_ID = '00000j780jz4';
const JOB_ARN = `arn:aws:bedrock:us-east-1:000000000000:model-invocation-job/${JOB_ID}`;
const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-bedrock-inference-role';
const CREATED_AT = new Date('2026-11-20T18:33:04.870Z');

function notFound(message: string): ResourceNotFoundException {
  return new ResourceNotFoundException({ message, $metadata: { httpStatusCode: 404 } });
}

beforeEach(() => {
  bedrockMock.reset();
});

describe('Bedrock inference routes', () => {
  describe('inference profiles', () => {
    it('should list every page of system profiles with each model and its Region', async () => {
      // Arrange
      bedrockMock
        .on(ListInferenceProfilesCommand)
        .resolvesOnce({
          inferenceProfileSummaries: [
            {
              inferenceProfileId: SYSTEM_PROFILE_ID,
              inferenceProfileArn: SYSTEM_PROFILE_ARN,
              inferenceProfileName: 'US Anthropic Claude 3 Haiku',
              description:
                'Routes requests to Anthropic Claude 3 Haiku in us-east-1 and us-west-2.',
              models: [{ modelArn: HAIKU_EAST }, { modelArn: HAIKU_WEST }],
              status: 'ACTIVE',
              type: 'SYSTEM_DEFINED',
              createdAt: CREATED_AT,
              updatedAt: CREATED_AT,
            },
          ],
          nextToken: 'page-2',
        })
        .resolvesOnce({ inferenceProfileSummaries: [] });

      // Act
      const response = await callRoute(routes, '/inference-profiles');

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        inferenceProfiles: [
          {
            id: SYSTEM_PROFILE_ID,
            arn: SYSTEM_PROFILE_ARN,
            name: 'US Anthropic Claude 3 Haiku',
            description: 'Routes requests to Anthropic Claude 3 Haiku in us-east-1 and us-west-2.',
            status: 'ACTIVE',
            type: 'SYSTEM_DEFINED',
            models: [
              { modelArn: HAIKU_EAST, modelId: HAIKU_ID, region: 'us-east-1' },
              { modelArn: HAIKU_WEST, modelId: HAIKU_ID, region: 'us-west-2' },
            ],
            createdAt: CREATED_AT.toISOString(),
            updatedAt: CREATED_AT.toISOString(),
          },
        ],
      });
      const calls = bedrockMock.commandCalls(ListInferenceProfilesCommand);
      expect(calls.map((call) => call.args[0].input)).toEqual([
        { typeEquals: 'SYSTEM_DEFINED', nextToken: undefined },
        { typeEquals: 'SYSTEM_DEFINED', nextToken: 'page-2' },
      ]);
    });

    it('should list application profiles when the type asks for them', async () => {
      // Arrange
      bedrockMock.on(ListInferenceProfilesCommand).resolves({ inferenceProfileSummaries: [] });

      // Act
      const response = await callRoute(routes, '/inference-profiles?type=APPLICATION');

      // Assert
      expect(response).toEqual({ status: 200, body: { inferenceProfiles: [] } });
      expect(bedrockMock.commandCalls(ListInferenceProfilesCommand)[0]?.args[0].input).toEqual({
        typeEquals: 'APPLICATION',
        nextToken: undefined,
      });
    });

    it('should refuse an unknown profile type', async () => {
      // Act
      const response = await callRoute(routes, '/inference-profiles?type=CUSTOM');

      // Assert
      expect(response.status).toBe(400);
      expect(bedrockMock.commandCalls(ListInferenceProfilesCommand)).toHaveLength(0);
    });

    it('should create a profile copied from the chosen ARN and answer 201 with it', async () => {
      // Arrange
      bedrockMock
        .on(CreateInferenceProfileCommand)
        .resolves({ inferenceProfileArn: APP_PROFILE_ARN, status: 'ACTIVE' });
      bedrockMock.on(GetInferenceProfileCommand).resolves({
        inferenceProfileId: APP_PROFILE_ID,
        inferenceProfileArn: APP_PROFILE_ARN,
        inferenceProfileName: 'lc-app',
        models: [{ modelArn: HAIKU_EAST }],
        status: 'ACTIVE',
        type: 'APPLICATION',
        createdAt: CREATED_AT,
        updatedAt: CREATED_AT,
      });

      // Act
      const response = await callRoute(routes, '/inference-profiles', 'POST', {
        name: 'lc-app',
        description: 'Team chat',
        copyFrom: SYSTEM_PROFILE_ARN,
        tags: { team: 'lc' },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        inferenceProfile: { id: APP_PROFILE_ID, name: 'lc-app', type: 'APPLICATION' },
      });
      expect(bedrockMock.commandCalls(CreateInferenceProfileCommand)[0]?.args[0].input).toEqual({
        inferenceProfileName: 'lc-app',
        description: 'Team chat',
        modelSource: { copyFrom: SYSTEM_PROFILE_ARN },
        tags: [{ key: 'team', value: 'lc' }],
      });
      expect(bedrockMock.commandCalls(GetInferenceProfileCommand)[0]?.args[0].input).toEqual({
        inferenceProfileIdentifier: APP_PROFILE_ARN,
      });
    });

    it.each<[Record<string, unknown>, string]>([
      [{ name: 'bad name!', copyFrom: SYSTEM_PROFILE_ARN }, 'a name with "!"'],
      [{ name: 'a--b', copyFrom: SYSTEM_PROFILE_ARN }, 'two separators in a row'],
      [{ name: 'ok', description: 'Fast, cheap', copyFrom: SYSTEM_PROFILE_ARN }, 'a comma'],
      [{ name: 'ok', copyFrom: HAIKU_ID }, 'a model id instead of an ARN'],
      [{ name: 'x'.repeat(65), copyFrom: SYSTEM_PROFILE_ARN }, 'a 65-character name'],
    ])('should refuse %j (%s)', async (body) => {
      // Act
      const response = await callRoute(routes, '/inference-profiles', 'POST', body);

      // Assert
      expect(response.status).toBe(400);
      expect(bedrockMock.commandCalls(CreateInferenceProfileCommand)).toHaveLength(0);
    });

    it('should get a profile by its URL-encoded id', async () => {
      // Arrange
      bedrockMock.on(GetInferenceProfileCommand).resolves({
        inferenceProfileId: SYSTEM_PROFILE_ID,
        inferenceProfileArn: SYSTEM_PROFILE_ARN,
        inferenceProfileName: 'US Anthropic Claude 3 Haiku',
        type: 'SYSTEM_DEFINED',
      });

      // Act
      const response = await callRoute(
        routes,
        `/inference-profiles/${encodeURIComponent(SYSTEM_PROFILE_ID)}`,
      );

      // Assert
      expect(response.status).toBe(200);
      expect(bedrockMock.commandCalls(GetInferenceProfileCommand)[0]?.args[0].input).toEqual({
        inferenceProfileIdentifier: SYSTEM_PROFILE_ID,
      });
    });

    it('should answer 404 for a profile the emulator does not know', async () => {
      // Arrange
      bedrockMock.on(GetInferenceProfileCommand).rejects(notFound('Inference profile not found.'));

      // Act
      const response = await callRoute(routes, '/inference-profiles/missing');

      // Assert
      expect(response).toEqual({
        status: 404,
        body: {
          error: { code: 'ResourceNotFoundException', message: 'Inference profile not found.' },
        },
      });
    });

    it('should delete a profile and answer 204', async () => {
      // Arrange
      bedrockMock.on(DeleteInferenceProfileCommand).resolves({});

      // Act
      const response = await callRoute(routes, `/inference-profiles/${APP_PROFILE_ID}`, 'DELETE');

      // Assert
      expect(response).toEqual({ status: 204, body: null });
      expect(bedrockMock.commandCalls(DeleteInferenceProfileCommand)[0]?.args[0].input).toEqual({
        inferenceProfileIdentifier: APP_PROFILE_ID,
      });
    });

    it('should read the tags by the ARN of the profile id', async () => {
      // Arrange
      bedrockMock
        .on(GetInferenceProfileCommand)
        .resolves({ inferenceProfileId: APP_PROFILE_ID, inferenceProfileArn: APP_PROFILE_ARN });
      bedrockMock.on(ListTagsForResourceCommand).resolves({ tags: [{ key: 'team', value: 'lc' }] });

      // Act
      const response = await callRoute(routes, `/inference-profiles/${APP_PROFILE_ID}/tags`);

      // Assert
      expect(response).toEqual({ status: 200, body: { tags: { team: 'lc' } } });
      expect(bedrockMock.commandCalls(ListTagsForResourceCommand)[0]?.args[0].input).toEqual({
        resourceARN: APP_PROFILE_ARN,
      });
    });

    it('should untag the removed keys and tag the rest when the tags are replaced', async () => {
      // Arrange
      bedrockMock.on(ListTagsForResourceCommand).resolves({
        tags: [
          { key: 'team', value: 'lc' },
          { key: 'old', value: 'yes' },
        ],
      });
      bedrockMock.on(UntagResourceCommand).resolves({});
      bedrockMock.on(TagResourceCommand).resolves({});

      // Act
      const response = await callRoute(
        routes,
        `/inference-profiles/${encodeURIComponent(APP_PROFILE_ARN)}/tags`,
        'PUT',
        { tags: { team: 'core', env: 'dev' } },
      );

      // Assert
      expect(response.status).toBe(204);
      expect(bedrockMock.commandCalls(GetInferenceProfileCommand)).toHaveLength(0);
      expect(bedrockMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
        resourceARN: APP_PROFILE_ARN,
        tagKeys: ['old'],
      });
      expect(bedrockMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
        resourceARN: APP_PROFILE_ARN,
        tags: [
          { key: 'team', value: 'core' },
          { key: 'env', value: 'dev' },
        ],
      });
    });

    it('should only untag when every tag is removed', async () => {
      // Arrange
      bedrockMock.on(ListTagsForResourceCommand).resolves({ tags: [{ key: 'team', value: 'lc' }] });
      bedrockMock.on(UntagResourceCommand).resolves({});

      // Act
      const response = await callRoute(
        routes,
        `/inference-profiles/${encodeURIComponent(APP_PROFILE_ARN)}/tags`,
        'PUT',
        { tags: {} },
      );

      // Assert
      expect(response.status).toBe(204);
      expect(bedrockMock.commandCalls(TagResourceCommand)).toHaveLength(0);
    });
  });

  describe('prompt routers', () => {
    const validRouter = {
      name: 'lc router',
      modelArns: [SYSTEM_PROFILE_ARN, SONNET_PROFILE_ARN],
      fallbackModelArn: SONNET_PROFILE_ARN,
      responseQualityDifference: 25,
    };

    it('should list the default routers by default', async () => {
      // Arrange
      bedrockMock.on(ListPromptRoutersCommand).resolves({
        promptRouterSummaries: [
          {
            promptRouterName: 'Anthropic Prompt Router',
            promptRouterArn: ROUTER_ARN,
            models: [{ modelArn: SYSTEM_PROFILE_ARN }, { modelArn: SONNET_PROFILE_ARN }],
            fallbackModel: { modelArn: SONNET_PROFILE_ARN },
            routingCriteria: { responseQualityDifference: 0 },
            status: 'AVAILABLE',
            type: 'default',
            createdAt: CREATED_AT,
            updatedAt: CREATED_AT,
          },
        ],
      });

      // Act
      const response = await callRoute(routes, '/prompt-routers');

      // Assert
      expect(response.body).toEqual({
        promptRouters: [
          {
            arn: ROUTER_ARN,
            name: 'Anthropic Prompt Router',
            description: null,
            status: 'AVAILABLE',
            type: 'default',
            modelArns: [SYSTEM_PROFILE_ARN, SONNET_PROFILE_ARN],
            fallbackModelArn: SONNET_PROFILE_ARN,
            responseQualityDifference: 0,
            createdAt: CREATED_AT.toISOString(),
            updatedAt: CREATED_AT.toISOString(),
          },
        ],
      });
      expect(bedrockMock.commandCalls(ListPromptRoutersCommand)[0]?.args[0].input).toEqual({
        type: 'default',
        nextToken: undefined,
      });
    });

    it('should configure a router and answer 201 with it', async () => {
      // Arrange
      bedrockMock.on(CreatePromptRouterCommand).resolves({ promptRouterArn: ROUTER_ARN });
      bedrockMock.on(GetPromptRouterCommand).resolves({
        promptRouterArn: ROUTER_ARN,
        promptRouterName: 'lc router',
        models: [{ modelArn: SYSTEM_PROFILE_ARN }, { modelArn: SONNET_PROFILE_ARN }],
        fallbackModel: { modelArn: SONNET_PROFILE_ARN },
        routingCriteria: { responseQualityDifference: 25 },
        status: 'AVAILABLE',
        type: 'custom',
      });

      // Act
      const response = await callRoute(routes, '/prompt-routers', 'POST', validRouter);

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        promptRouter: { arn: ROUTER_ARN, type: 'custom', responseQualityDifference: 25 },
      });
      expect(bedrockMock.commandCalls(CreatePromptRouterCommand)[0]?.args[0].input).toEqual({
        promptRouterName: 'lc router',
        description: undefined,
        models: [{ modelArn: SYSTEM_PROFILE_ARN }, { modelArn: SONNET_PROFILE_ARN }],
        fallbackModel: { modelArn: SONNET_PROFILE_ARN },
        routingCriteria: { responseQualityDifference: 25 },
      });
    });

    it.each<[Record<string, unknown>, string]>([
      [{ responseQualityDifference: 12 }, 'a quality difference that is not a multiple of 5'],
      [{ responseQualityDifference: 105 }, 'a quality difference above 100'],
      [{ modelArns: [SYSTEM_PROFILE_ARN] }, 'one model'],
      [{ modelArns: [SONNET_PROFILE_ARN, SONNET_PROFILE_ARN] }, 'the same model twice'],
      [{ fallbackModelArn: HAIKU_EAST }, 'a fallback that is not one of the models'],
      [{ name: 'lc__router' }, 'two separators in a row'],
    ])('should refuse %j (%s)', async (changes) => {
      // Act
      const response = await callRoute(routes, '/prompt-routers', 'POST', {
        ...validRouter,
        ...changes,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(bedrockMock.commandCalls(CreatePromptRouterCommand)).toHaveLength(0);
    });

    it('should get and delete a router by its URL-encoded ARN', async () => {
      // Arrange
      bedrockMock.on(GetPromptRouterCommand).resolves({ promptRouterArn: ROUTER_ARN });
      bedrockMock.on(DeletePromptRouterCommand).resolves({});
      const path = `/prompt-routers/${encodeURIComponent(ROUTER_ARN)}`;

      // Act
      const getResponse = await callRoute(routes, path);
      const deleteResponse = await callRoute(routes, path, 'DELETE');

      // Assert
      expect(getResponse.status).toBe(200);
      expect(deleteResponse.status).toBe(204);
      expect(bedrockMock.commandCalls(DeletePromptRouterCommand)[0]?.args[0].input).toEqual({
        promptRouterArn: ROUTER_ARN,
      });
    });

    it('should pass on the 400 the emulator answers for deleting a default router', async () => {
      // Arrange
      bedrockMock.on(DeletePromptRouterCommand).rejects(
        new ValidationException({
          message: "You don't have the permission to delete the default prompt router.",
          $metadata: { httpStatusCode: 400 },
        }),
      );

      // Act
      const response = await callRoute(
        routes,
        `/prompt-routers/${encodeURIComponent(ROUTER_ARN)}`,
        'DELETE',
      );

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { code: 'ValidationException' } });
    });
  });

  describe('batch inference jobs', () => {
    const validJob = {
      jobName: 'lc-bedrock-inference-job',
      modelId: HAIKU_ID,
      invocationType: 'Converse',
      inputS3Uri: 's3://lc-bucket/in/records.jsonl',
      outputS3Uri: 's3://lc-bucket/out/',
      roleArn: ROLE_ARN,
    };

    it('should list every page of jobs newest first with their record counts', async () => {
      // Arrange
      bedrockMock
        .on(ListModelInvocationJobsCommand)
        .resolvesOnce({
          invocationJobSummaries: [
            {
              jobArn: JOB_ARN,
              jobName: 'lc-job',
              modelId: HAIKU_ID,
              roleArn: ROLE_ARN,
              submitTime: CREATED_AT,
              status: 'Completed',
              modelInvocationType: 'InvokeModel',
              inputDataConfig: { s3InputDataConfig: { s3Uri: 's3://lc-bucket/in.jsonl' } },
              outputDataConfig: { s3OutputDataConfig: { s3Uri: 's3://lc-bucket/out/' } },
              totalRecordCount: 3,
              processedRecordCount: 3,
              successRecordCount: 2,
              errorRecordCount: 1,
              timeoutDurationInHours: 24,
            },
          ],
          nextToken: 'next',
        })
        .resolvesOnce({ invocationJobSummaries: [] });

      // Act
      const response = await callRoute(routes, '/batch-inference-jobs');

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        jobs: [
          {
            arn: JOB_ARN,
            id: JOB_ID,
            name: 'lc-job',
            modelId: HAIKU_ID,
            roleArn: ROLE_ARN,
            status: 'Completed',
            message: null,
            invocationType: 'InvokeModel',
            inputS3Uri: 's3://lc-bucket/in.jsonl',
            inputFormat: null,
            outputS3Uri: 's3://lc-bucket/out/',
            submitTime: CREATED_AT.toISOString(),
            lastModifiedTime: null,
            endTime: null,
            timeoutHours: 24,
            expirationTime: null,
            records: { total: 3, processed: 3, success: 2, error: 1 },
          },
        ],
      });
      expect(bedrockMock.commandCalls(ListModelInvocationJobsCommand)[1]?.args[0].input).toEqual({
        sortBy: 'CreationTime',
        sortOrder: 'Descending',
        nextToken: 'next',
      });
    });

    it('should create a job and answer 201 with it', async () => {
      // Arrange
      bedrockMock.on(CreateModelInvocationJobCommand).resolves({ jobArn: JOB_ARN });
      bedrockMock.on(GetModelInvocationJobCommand).resolves({
        jobArn: JOB_ARN,
        jobName: validJob.jobName,
        modelId: HAIKU_ID,
        roleArn: ROLE_ARN,
        inputDataConfig: undefined,
        outputDataConfig: undefined,
        submitTime: CREATED_AT,
        status: 'Submitted',
      });

      // Act
      const response = await callRoute(routes, '/batch-inference-jobs', 'POST', {
        ...validJob,
        timeoutHours: 48,
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({ job: { id: JOB_ID, status: 'Submitted' } });
      expect(bedrockMock.commandCalls(CreateModelInvocationJobCommand)[0]?.args[0].input).toEqual({
        jobName: validJob.jobName,
        modelId: HAIKU_ID,
        modelInvocationType: 'Converse',
        roleArn: ROLE_ARN,
        inputDataConfig: { s3InputDataConfig: { s3Uri: validJob.inputS3Uri } },
        outputDataConfig: { s3OutputDataConfig: { s3Uri: validJob.outputS3Uri } },
        timeoutDurationInHours: 48,
      });
    });

    it.each<[Record<string, unknown>, string]>([
      [{ jobName: 'lc_job' }, 'an underscore in the job name'],
      [{ jobName: '-job' }, 'a leading hyphen'],
      [{ jobName: 'j'.repeat(64) }, 'a 64-character job name'],
      [{ inputS3Uri: 'https://bucket/in.jsonl' }, 'an input that is not an S3 URI'],
      [{ roleArn: 'lc-role' }, 'a role name instead of an ARN'],
      [{ timeoutHours: 23 }, 'a timeout under 24 hours'],
      [{ timeoutHours: 169 }, 'a timeout over 168 hours'],
      [{ invocationType: 'Chat' }, 'an unknown invocation type'],
    ])('should refuse %j (%s)', async (changes) => {
      // Act
      const response = await callRoute(routes, '/batch-inference-jobs', 'POST', {
        ...validJob,
        ...changes,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(bedrockMock.commandCalls(CreateModelInvocationJobCommand)).toHaveLength(0);
    });

    it('should not report a created job as refused when it can not be read afterwards', async () => {
      // Arrange: a 4xx would make the form delete the new role that the job uses
      bedrockMock.on(CreateModelInvocationJobCommand).resolves({ jobArn: JOB_ARN });
      bedrockMock.on(GetModelInvocationJobCommand).rejects(notFound('No such job.'));

      // Act
      const response = await callRoute(routes, '/batch-inference-jobs', 'POST', validJob);

      // Assert
      expect(response.status).toBe(500);
      expect(response.body?.error).toMatchObject({
        message:
          'The batch inference job was created, but it could not be read afterwards: No such job.',
      });
    });

    it('should stop a job by its ARN when the request names its id', async () => {
      // Arrange
      bedrockMock
        .on(GetModelInvocationJobCommand, { jobIdentifier: JOB_ID })
        .resolves({ jobArn: JOB_ARN, status: 'InProgress' } as GetModelInvocationJobCommandOutput);
      bedrockMock.on(StopModelInvocationJobCommand).resolves({});

      // Act
      const response = await callRoute(routes, `/batch-inference-jobs/${JOB_ID}/stop`, 'POST');

      // Assert
      expect(response).toEqual({ status: 204, body: null });
      expect(bedrockMock.commandCalls(StopModelInvocationJobCommand)[0]?.args[0].input).toEqual({
        jobIdentifier: JOB_ARN,
      });
    });

    it('should answer 404 and stop nothing when the job does not exist', async () => {
      // Arrange
      bedrockMock.on(GetModelInvocationJobCommand).rejects(notFound('No such job.'));

      // Act
      const response = await callRoute(routes, '/batch-inference-jobs/missing/stop', 'POST');

      // Assert
      expect(response.status).toBe(404);
      expect(bedrockMock.commandCalls(StopModelInvocationJobCommand)).toHaveLength(0);
    });

    it('should answer 404 for a job the emulator does not know', async () => {
      // Arrange
      bedrockMock
        .on(GetModelInvocationJobCommand)
        .rejects(notFound('no batch inference job answers to missing'));

      // Act
      const response = await callRoute(routes, '/batch-inference-jobs/missing');

      // Assert
      expect(response.status).toBe(404);
    });
  });

  describe('Provisioned Throughput', () => {
    const MODEL_ARN = 'arn:aws:bedrock:us-east-1::foundation-model/cohere.command-text-v14:7:4k';
    const THROUGHPUT_ARN = 'arn:aws:bedrock:us-east-1:000000000000:provisioned-model/00000abc1234';
    const THROUGHPUT_PATH = `/provisioned-throughputs/${encodeURIComponent(THROUGHPUT_ARN)}`;
    const STORED = {
      provisionedModelName: 'lc-throughput',
      provisionedModelArn: THROUGHPUT_ARN,
      modelArn: MODEL_ARN,
      desiredModelArn: MODEL_ARN,
      foundationModelArn: MODEL_ARN,
      modelUnits: 2,
      desiredModelUnits: 2,
      status: 'InService' as const,
      commitmentDuration: 'OneMonth' as const,
      commitmentExpirationTime: new Date('2026-12-20T18:33:04.870Z'),
      creationTime: CREATED_AT,
      lastModifiedTime: CREATED_AT,
    };
    const THROUGHPUT_DTO = {
      arn: THROUGHPUT_ARN,
      name: 'lc-throughput',
      status: 'InService',
      failureMessage: null,
      modelArn: MODEL_ARN,
      modelUnits: 2,
      commitmentTerm: 'OneMonth',
      commitmentEndsAt: '2026-12-20T18:33:04.870Z',
      createdAt: '2026-11-20T18:33:04.870Z',
      updatedAt: '2026-11-20T18:33:04.870Z',
    };
    const PURCHASE = {
      name: 'lc-throughput',
      modelId: 'cohere.command-text-v14:7:4k',
      modelUnits: 2,
      commitmentTerm: 'OneMonth',
    };

    it('should list every page', async () => {
      // Arrange
      const other = { ...STORED, provisionedModelName: 'lc-other', commitmentDuration: undefined };
      bedrockMock
        .on(ListProvisionedModelThroughputsCommand)
        .resolvesOnce({ provisionedModelSummaries: [STORED], nextToken: 'next' })
        .resolvesOnce({ provisionedModelSummaries: [other] });

      // Act
      const response = await callRoute(routes, '/provisioned-throughputs');

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          provisionedThroughputs: [
            THROUGHPUT_DTO,
            { ...THROUGHPUT_DTO, name: 'lc-other', commitmentTerm: null },
          ],
        },
      });
    });

    it('should purchase with the chosen units and term and answer 201 with it', async () => {
      // Arrange
      bedrockMock
        .on(CreateProvisionedModelThroughputCommand)
        .resolves({ provisionedModelArn: THROUGHPUT_ARN });
      bedrockMock
        .on(GetProvisionedModelThroughputCommand, { provisionedModelId: THROUGHPUT_ARN })
        .resolves(STORED);

      // Act
      const response = await callRoute(routes, '/provisioned-throughputs', 'POST', {
        ...PURCHASE,
        tags: { team: 'lc' },
      });

      // Assert
      expect(response).toEqual({ status: 201, body: { provisionedThroughput: THROUGHPUT_DTO } });
      const [purchase] = bedrockMock.commandCalls(CreateProvisionedModelThroughputCommand);
      expect(purchase?.args[0].input).toEqual({
        provisionedModelName: 'lc-throughput',
        modelId: 'cohere.command-text-v14:7:4k',
        modelUnits: 2,
        commitmentDuration: 'OneMonth',
        tags: [{ key: 'team', value: 'lc' }],
      });
    });

    it.each([
      ['no units', { modelUnits: 0 }],
      ['half a unit', { modelUnits: 1.5 }],
      ['no term', { commitmentTerm: undefined }],
      ['a name with a space', { name: 'lc throughput' }],
    ])('should refuse a purchase with %s', async (_problem, change) => {
      // Act
      const response = await callRoute(routes, '/provisioned-throughputs', 'POST', {
        ...PURCHASE,
        ...change,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(bedrockMock.commandCalls(CreateProvisionedModelThroughputCommand)).toHaveLength(0);
    });

    it('should get one by its URL-encoded ARN with why it failed', async () => {
      // Arrange
      bedrockMock
        .on(GetProvisionedModelThroughputCommand, { provisionedModelId: THROUGHPUT_ARN })
        .resolves({ ...STORED, status: 'Failed', failureMessage: 'No capacity.' });

      // Act
      const response = await callRoute(routes, THROUGHPUT_PATH);

      // Assert
      expect(response.body).toEqual({
        provisionedThroughput: {
          ...THROUGHPUT_DTO,
          status: 'Failed',
          failureMessage: 'No capacity.',
        },
      });
    });

    it('should delete one by its ARN and answer 204', async () => {
      // Arrange
      bedrockMock.on(DeleteProvisionedModelThroughputCommand).resolves({});

      // Act
      const response = await callRoute(routes, THROUGHPUT_PATH, 'DELETE');

      // Assert
      expect(response.status).toBe(204);
      const [deletion] = bedrockMock.commandCalls(DeleteProvisionedModelThroughputCommand);
      expect(deletion?.args[0].input).toEqual({ provisionedModelId: THROUGHPUT_ARN });
    });
  });
});
