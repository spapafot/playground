import {
  GetBucketTaggingCommand,
  GetObjectTaggingCommand,
  PutObjectTaggingCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  DeleteJobTaggingCommand,
  DeleteStorageLensConfigurationTaggingCommand,
  GetAccessPointCommand,
  GetJobTaggingCommand,
  GetStorageLensConfigurationTaggingCommand,
  ListTagsForResourceCommand as ListControlTagsCommand,
  PutJobTaggingCommand,
  PutStorageLensConfigurationTaggingCommand,
  S3ControlClient,
  TagResourceCommand as TagControlCommand,
  UntagResourceCommand as UntagControlCommand,
} from '@aws-sdk/client-s3-control';
import {
  ListTagsForResourceCommand as ListFileTagsCommand,
  S3FilesClient,
  TagResourceCommand as TagFileCommand,
  UntagResourceCommand as UntagFileCommand,
} from '@aws-sdk/client-s3files';
import {
  GetTableBucketCommand,
  ListTableBucketsCommand,
  ListTagsForResourceCommand as ListTableTagsCommand,
  S3TablesClient,
  TagResourceCommand as TagTableCommand,
  UntagResourceCommand as UntagTableCommand,
} from '@aws-sdk/client-s3tables';
import {
  GetVectorBucketCommand,
  ListTagsForResourceCommand as ListVectorTagsCommand,
  S3VectorsClient,
  TagResourceCommand as TagVectorCommand,
  UntagResourceCommand as UntagVectorCommand,
} from '@aws-sdk/client-s3vectors';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createAccessPointsRoutes } from '../access-points/routes.js';
import { createBatchOperationsRoutes } from '../batch-operations/routes.js';
import { createFileSystemsRoutes } from '../file-systems/routes.js';
import { createObjectActionsRoutes } from '../object-actions/routes.js';
import { createPropertiesRoutes } from '../properties/routes.js';
import { createTestS3Context } from '../s3-test-context.js';
import { createStorageLensRoutes } from '../storage-lens/routes.js';
import { createTableBucketsRoutes } from '../table-buckets/routes.js';
import { createVectorBucketsRoutes } from '../vector-buckets/routes.js';
import { awsError, callRoute, createTestAreaContext, withApiErrors } from './area-test-context.js';

const s3Mock = mockClient(S3Client);
const controlMock = mockClient(S3ControlClient);
const filesMock = mockClient(S3FilesClient);
const tablesMock = mockClient(S3TablesClient);
const vectorsMock = mockClient(S3VectorsClient);

const LOADED = { team: 'web', stage: 'test', old: 'yes', 'aws:owner': 'stack' };
/** Elsewhere the team changed and the cost was added. */
const CURRENT = { ...LOADED, team: 'api', cost: 'shared' };
/** The user changed the stage, removed "old" and added "new". */
const EDITED = { team: 'web', stage: 'live', new: '1' };

const CURRENT_LIST = Object.entries(CURRENT).map(([Key, Value]) => ({ Key, Value }));
const CHANGED_LIST = [
  { Key: 'stage', Value: 'live' },
  { Key: 'new', Value: '1' },
];
const SAVED_LIST = [
  { Key: 'team', Value: 'api' },
  { Key: 'stage', Value: 'live' },
  { Key: 'aws:owner', Value: 'stack' },
  { Key: 'cost', Value: 'shared' },
  { Key: 'new', Value: '1' },
];

const area = createTestAreaContext();
const s3 = createTestS3Context();

beforeEach(() => {
  s3Mock.reset();
  controlMock.reset();
  filesMock.reset();
  tablesMock.reset();
  vectorsMock.reset();
  s3Mock.onAnyCommand().resolves({});
  controlMock.onAnyCommand().resolves({});
  filesMock.onAnyCommand().resolves({});
  tablesMock.onAnyCommand().resolves({});
  vectorsMock.onAnyCommand().resolves({});
  s3Mock.on(GetBucketTaggingCommand).resolves({ TagSet: CURRENT_LIST });
  s3Mock.on(GetObjectTaggingCommand).resolves({ TagSet: CURRENT_LIST });
  controlMock.on(GetAccessPointCommand).resolves({ AccessPointArn: 'access-point-arn' });
  controlMock.on(ListControlTagsCommand).resolves({ Tags: CURRENT_LIST });
  controlMock.on(GetJobTaggingCommand).resolves({ Tags: CURRENT_LIST });
  controlMock.on(GetStorageLensConfigurationTaggingCommand).resolves({ Tags: CURRENT_LIST });
  filesMock.on(ListFileTagsCommand).resolves({
    tags: Object.entries(CURRENT).map(([key, value]) => ({ key, value })),
  });
  tablesMock.on(ListTableBucketsCommand).resolves({ tableBuckets: [] });
  tablesMock.on(GetTableBucketCommand).resolves({});
  tablesMock.on(ListTableTagsCommand).resolves({ tags: CURRENT });
  vectorsMock
    .on(GetVectorBucketCommand)
    .resolves({
      vectorBucket: {
        vectorBucketName: 'demo',
        vectorBucketArn: 'vector-arn',
        creationTime: new Date(0),
      },
    })
    .on(ListVectorTagsCommand)
    .resolves({ tags: CURRENT });
});

const BODY = { tags: EDITED, loaded: LOADED };

describe('tags that changed elsewhere since the page was opened', () => {
  it('should stay on an access point and a bucket', async () => {
    const accessPoint = await callRoute(
      withApiErrors(createAccessPointsRoutes(area)),
      '/access-points/demo/tags',
      'PUT',
      BODY,
    );
    const bucket = await callRoute(
      withApiErrors(createPropertiesRoutes(s3)),
      '/buckets/demo/tags',
      'PUT',
      BODY,
    );

    expect([accessPoint.status, bucket.status]).toEqual([204, 204]);
    const removed = controlMock.commandCalls(UntagControlCommand).map(({ args }) => args[0].input);
    const set = controlMock.commandCalls(TagControlCommand).map(({ args }) => args[0].input);
    expect(removed).toMatchObject([{ TagKeys: ['old'] }, { TagKeys: ['old'] }]);
    expect(set).toMatchObject([{ Tags: CHANGED_LIST }, { Tags: CHANGED_LIST }]);
  });

  it('should stay on a table bucket', async () => {
    const response = await callRoute(
      withApiErrors(createTableBucketsRoutes(area)),
      '/table-buckets/demo/tags',
      'PUT',
      BODY,
    );

    expect(response.status).toBe(204);
    expect(tablesMock.commandCalls(UntagTableCommand)[0]?.args[0].input.tagKeys).toEqual(['old']);
    expect(tablesMock.commandCalls(TagTableCommand)[0]?.args[0].input.tags).toEqual({
      stage: 'live',
      new: '1',
    });
  });

  it('should stay on a vector bucket', async () => {
    const response = await callRoute(
      withApiErrors(createVectorBucketsRoutes(area)),
      '/vector-buckets/demo/tags',
      'PUT',
      BODY,
    );

    expect(response.status).toBe(204);
    expect(vectorsMock.commandCalls(UntagVectorCommand)[0]?.args[0].input.tagKeys).toEqual(['old']);
    expect(vectorsMock.commandCalls(TagVectorCommand)[0]?.args[0].input.tags).toEqual({
      stage: 'live',
      new: '1',
    });
  });

  it('should stay on a file system', async () => {
    const response = await callRoute(
      withApiErrors(createFileSystemsRoutes(area)),
      '/file-systems/fs-11111111111111111/tags',
      'PUT',
      BODY,
    );

    expect(response.status).toBe(204);
    expect(filesMock.commandCalls(UntagFileCommand)[0]?.args[0].input.tagKeys).toEqual(['old']);
    expect(filesMock.commandCalls(TagFileCommand)[0]?.args[0].input.tags).toEqual([
      { key: 'stage', value: 'live' },
      { key: 'new', value: '1' },
    ]);
  });

  it('should stay on a batch job and a Storage Lens dashboard', async () => {
    await callRoute(
      withApiErrors(createBatchOperationsRoutes(area)),
      '/batch-jobs/job-1/tags',
      'PUT',
      BODY,
    );
    await callRoute(
      withApiErrors(createStorageLensRoutes(area)),
      '/storage-lens/costs/tags',
      'PUT',
      BODY,
    );

    expect(controlMock.commandCalls(PutJobTaggingCommand)[0]?.args[0].input.Tags).toEqual(
      SAVED_LIST,
    );
    expect(
      controlMock.commandCalls(PutStorageLensConfigurationTaggingCommand)[0]?.args[0].input.Tags,
    ).toEqual(SAVED_LIST);
    expect(controlMock.commandCalls(DeleteJobTaggingCommand)).toHaveLength(0);
    expect(controlMock.commandCalls(DeleteStorageLensConfigurationTaggingCommand)).toHaveLength(0);
  });

  it('should stay on an object', async () => {
    const response = await callRoute(
      withApiErrors(createObjectActionsRoutes(s3)),
      '/buckets/photos/object-actions/tags',
      'POST',
      { ...BODY, mode: 'replace', targets: { objects: [{ key: 'a.txt' }] } },
    );

    expect(response.status).toBe(200);
    expect(s3Mock.commandCalls(PutObjectTaggingCommand)[0]?.args[0].input.Tagging).toEqual({
      TagSet: SAVED_LIST,
    });
  });
});

describe('a tag save that fails halfway', () => {
  it('should bring the removed tags back', async () => {
    controlMock.on(TagControlCommand, { Tags: CHANGED_LIST }).rejects(awsError('TooManyTags', 400));

    const response = await callRoute(
      withApiErrors(createAccessPointsRoutes(area)),
      '/access-points/demo/tags',
      'PUT',
      BODY,
    );

    expect(response.status).toBe(400);
    expect(controlMock.commandCalls(TagControlCommand)[1]?.args[0].input.Tags).toEqual([
      { Key: 'old', Value: 'yes' },
    ]);
  });
});
