import {
  CreateStorageLensGroupCommand,
  GetStorageLensGroupCommand,
  ListTagsForResourceCommand,
  S3ControlClient,
  UpdateStorageLensGroupCommand,
} from '@aws-sdk/client-s3-control';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  awsError,
  callRoute,
  createTestAreaContext,
  TEST_ACCOUNT_ID,
  withApiErrors,
} from '../shared/area-test-context.js';
import type { GroupFilter } from './group-filter.js';
import { createStorageLensGroupsRoutes } from './routes.js';

const controlMock = mockClient(S3ControlClient);
const GROUP_ARN = `arn:aws:s3:us-east-1:${TEST_ACCOUNT_ID}:storage-lens-group/logs`;
const NO_FILTER: GroupFilter = {
  operator: 'and',
  prefixes: [],
  suffixes: [],
  tags: [],
  objectAge: null,
  objectSize: null,
};

function routes() {
  return withApiErrors(createStorageLensGroupsRoutes(createTestAreaContext()));
}

describe('Storage Lens group routes', () => {
  beforeEach(() => {
    controlMock.reset();
    controlMock.on(CreateStorageLensGroupCommand).resolves({});
    controlMock.on(UpdateStorageLensGroupCommand).resolves({});
  });

  it('should send a single filter without a logical operator', async () => {
    const { status } = await callRoute(routes(), '/storage-lens-groups', 'POST', {
      name: 'logs',
      filter: { ...NO_FILTER, suffixes: ['.log', '.gz'] },
      tags: { team: 'ops' },
    });

    expect(status).toBe(201);
    expect(controlMock.commandCalls(CreateStorageLensGroupCommand)[0]?.args[0].input).toEqual({
      AccountId: TEST_ACCOUNT_ID,
      StorageLensGroup: { Name: 'logs', Filter: { MatchAnySuffix: ['.log', '.gz'] } },
      Tags: [{ Key: 'team', Value: 'ops' }],
    });
  });

  it('should answer 409 in plain words when the name is taken', async () => {
    controlMock
      .on(CreateStorageLensGroupCommand)
      .rejects(
        awsError(
          'InvalidRequestException',
          400,
          'A Storage Lens group named logs already exists in this account; change it with ' +
            'UpdateStorageLensGroup.',
        ),
      );

    const response = await callRoute(routes(), '/storage-lens-groups', 'POST', {
      name: 'logs',
      filter: { ...NO_FILTER, suffixes: ['.log'] },
    });

    expect(response).toMatchObject({
      status: 409,
      body: {
        error: {
          message: 'A Storage Lens group named "logs" already exists. Choose another name.',
        },
      },
    });
  });

  it('should join several filters with the chosen operator', async () => {
    const { status } = await callRoute(routes(), '/storage-lens-groups/logs', 'PUT', {
      filter: {
        ...NO_FILTER,
        operator: 'or',
        prefixes: ['logs/'],
        tags: [{ key: 'kind', value: 'log' }],
        objectAge: { min: 30 },
      },
    });

    expect(status).toBe(204);
    expect(controlMock.commandCalls(UpdateStorageLensGroupCommand)[0]?.args[0].input).toEqual({
      AccountId: TEST_ACCOUNT_ID,
      Name: 'logs',
      StorageLensGroup: {
        Name: 'logs',
        Filter: {
          Or: {
            MatchAnyPrefix: ['logs/'],
            MatchAnyTag: [{ Key: 'kind', Value: 'log' }],
            MatchObjectAge: { DaysGreaterThan: 30 },
          },
        },
      },
    });
  });

  it('should refuse a filter that was built from an older one', async () => {
    controlMock.on(GetStorageLensGroupCommand).resolves({
      StorageLensGroup: {
        Name: 'logs',
        StorageLensGroupArn: GROUP_ARN,
        Filter: { MatchAnyPrefix: ['logs/'] },
      },
    });
    controlMock.on(UpdateStorageLensGroupCommand).resolves({});
    const save = (loaded: object) =>
      callRoute(routes(), '/storage-lens-groups/logs', 'PUT', {
        filter: { ...NO_FILTER, prefixes: ['audit/'] },
        loaded,
      });

    const outdated = await save({ ...NO_FILTER, prefixes: ['old/'] });
    const current = await save({ ...NO_FILTER, prefixes: ['logs/'] });

    expect(outdated).toMatchObject({
      status: 409,
      body: { error: { code: 'ChangedSinceOpened' } },
    });
    expect(current.status).toBe(204);
    expect(controlMock.commandCalls(UpdateStorageLensGroupCommand)).toHaveLength(1);
  });

  it('should read a group with its filter and tags', async () => {
    controlMock.on(GetStorageLensGroupCommand).resolves({
      StorageLensGroup: {
        Name: 'logs',
        StorageLensGroupArn: GROUP_ARN,
        Filter: { And: { MatchAnyPrefix: ['logs/'], MatchObjectSize: { BytesLessThan: 1024 } } },
      },
    });
    controlMock.on(ListTagsForResourceCommand).resolves({ Tags: [{ Key: 'team', Value: 'ops' }] });

    const { body } = await callRoute(routes(), '/storage-lens-groups/logs');

    expect(body).toEqual({
      group: {
        name: 'logs',
        arn: GROUP_ARN,
        filter: { ...NO_FILTER, prefixes: ['logs/'], objectSize: { max: 1024 } },
        tags: { team: 'ops' },
      },
    });
  });

  it.each([
    ['no filter', NO_FILTER],
    ['a minimum above the maximum', { ...NO_FILTER, objectAge: { min: 10, max: 5 } }],
    ['an empty range', { ...NO_FILTER, objectSize: {} }],
  ])('should refuse a group with %s', async (_, filter) => {
    const { status } = await callRoute(routes(), '/storage-lens-groups', 'POST', {
      name: 'logs',
      filter,
    });

    expect(status).toBe(400);
    expect(controlMock.commandCalls(CreateStorageLensGroupCommand)).toHaveLength(0);
  });
});
