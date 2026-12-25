import {
  GetFunctionConfigurationCommand,
  LambdaClient,
  ListTagsCommand,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  activeConfiguration,
  callRoute,
  createTestLambdaContext,
  TEST_FUNCTION_ARN,
  TEST_FUNCTION_NAME,
  withApiErrors,
} from '../lambda-test-context.js';
import { apiError } from '../lambda-common.js';
import { createTagsRoutes } from './routes.js';

const lambdaMock = mockClient(LambdaClient);
const PATH = `/functions/${TEST_FUNCTION_NAME}/tags`;
const routes = withApiErrors(createTagsRoutes(createTestLambdaContext()));

beforeEach(() => {
  lambdaMock.reset();
  lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
  lambdaMock.on(ListTagsCommand).resolves({ Tags: { team: 'orders', stage: 'dev' } });
  lambdaMock.on(TagResourceCommand).resolves({});
  lambdaMock.on(UntagResourceCommand).resolves({});
});

describe('function tags', () => {
  it('should list the tags of the function ARN', async () => {
    const response = await callRoute(routes, PATH);

    expect(response.body).toEqual({ tags: { team: 'orders', stage: 'dev' } });
    expect(lambdaMock.commandCalls(ListTagsCommand)[0]?.args[0].input).toEqual({
      Resource: TEST_FUNCTION_ARN,
    });
  });

  it('should only send what changed', async () => {
    const response = await callRoute(routes, PATH, 'PUT', {
      tags: { stage: 'prod', team: 'orders' },
    });

    expect(response.status).toBe(204);
    expect(lambdaMock.commandCalls(UntagResourceCommand)).toHaveLength(0);
    expect(lambdaMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
      Resource: TEST_FUNCTION_ARN,
      Tags: { stage: 'prod' },
    });
  });

  it('should remove the keys that are gone', async () => {
    await callRoute(routes, PATH, 'PUT', { tags: {} });

    expect(lambdaMock.commandCalls(UntagResourceCommand)[0]?.args[0].input.TagKeys).toEqual([
      'team',
      'stage',
    ]);
    expect(lambdaMock.commandCalls(TagResourceCommand)).toHaveLength(0);
  });

  it('should keep what was changed elsewhere since the page was opened', async () => {
    lambdaMock.on(ListTagsCommand).resolves({
      Tags: { team: 'payments', stage: 'dev', added: 'elsewhere', 'aws:cloudformation:x': '1' },
    });

    const response = await callRoute(routes, PATH, 'PUT', {
      tags: { team: 'orders', owner: 'me' },
      loaded: { team: 'orders', stage: 'dev' },
    });

    expect(response.status).toBe(204);
    expect(lambdaMock.commandCalls(TagResourceCommand)[0]?.args[0].input.Tags).toEqual({
      owner: 'me',
    });
    expect(lambdaMock.commandCalls(UntagResourceCommand)[0]?.args[0].input.TagKeys).toEqual([
      'stage',
    ]);
  });

  it('should remove nothing when the new tags are refused', async () => {
    lambdaMock
      .on(TagResourceCommand)
      .rejects(apiError('InvalidParameterValueException', 400, 'Bad tag'));

    const response = await callRoute(routes, PATH, 'PUT', { tags: { owner: 'me' } });

    expect(response.status).toBe(400);
    expect(lambdaMock.commandCalls(UntagResourceCommand)).toHaveLength(0);
  });

  it('should refuse a reserved key', async () => {
    const response = await callRoute(routes, PATH, 'PUT', { tags: { 'aws:x': '1' } });

    expect(response.status).toBe(400);
  });
});

describe('tags of other Lambda resources', () => {
  const MAPPING_ARN = 'arn:aws:lambda:us-east-1:000000000000:event-source-mapping:1-2-3';
  const RESOURCE_PATH = `/resource-tags/${encodeURIComponent(MAPPING_ARN)}`;

  it('should list the tags of the ARN in the path', async () => {
    const response = await callRoute(routes, RESOURCE_PATH);

    expect(response).toEqual({ status: 200, body: { tags: { team: 'orders', stage: 'dev' } } });
    expect(lambdaMock.commandCalls(ListTagsCommand)[0]?.args[0].input.Resource).toBe(MAPPING_ARN);
  });

  it('should refuse a path that is no ARN', async () => {
    const response = await callRoute(routes, '/resource-tags/orders');

    expect(response.status).toBe(400);
  });
});
