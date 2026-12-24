import {
  CreateTagsCommand,
  DeleteTagsCommand,
  DescribeTagsCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createTagsRoutes } from './routes.js';
import { diffTags } from './tags-service.js';

const INSTANCE_ID = 'i-00000000000000001';

const ec2Mock = mockClient(EC2Client);
const routes = createTagsRoutes(createTestContext());

function describedTag(key: string, value: string) {
  return { Key: key, Value: value, ResourceId: INSTANCE_ID, ResourceType: 'instance' as const };
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('diffTags', () => {
  it('should remove missing keys and write only new or changed values', () => {
    // Arrange
    const current = [
      { key: 'Name', value: 'web' },
      { key: 'team', value: 'blue' },
      { key: 'stage', value: 'dev' },
    ];
    const desired = [
      { key: 'Name', value: 'web' },
      { key: 'team', value: 'green' },
      { key: 'owner', value: '' },
    ];

    // Act
    const changes = diffTags(current, desired);

    // Assert
    expect(changes).toEqual({
      removedKeys: ['stage'],
      changedTags: [
        { key: 'team', value: 'green' },
        { key: 'owner', value: '' },
      ],
    });
  });
});

describe('EC2 tags routes', () => {
  describe('GET /:resourceId', () => {
    it('should answer the tags of the resource from a resource-id filter', async () => {
      // Arrange
      ec2Mock.on(DescribeTagsCommand).resolves({ Tags: [describedTag('Name', 'web')] });

      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}`);

      // Assert
      expect(response).toEqual({ status: 200, body: { tags: [{ key: 'Name', value: 'web' }] } });
      expect(ec2Mock.commandCalls(DescribeTagsCommand)[0]?.args[0].input.Filters).toEqual([
        { Name: 'resource-id', Values: [INSTANCE_ID] },
      ]);
    });

    it('should accept the UUID of Reserved Instances', async () => {
      // Arrange
      ec2Mock.on(DescribeTagsCommand).resolves({ Tags: [] });

      // Act
      const response = await callRoutes(routes, '/ec200000-0000-8000-8000-0000000000a1');

      // Assert
      expect(response).toEqual({ status: 200, body: { tags: [] } });
    });

    it('should reject a value that is not an EC2 resource ID', async () => {
      // Act
      const response = await callRoutes(routes, '/not_an_id');

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.commandCalls(DescribeTagsCommand)).toHaveLength(0);
    });
  });

  describe('PUT /:resourceId', () => {
    it('should delete removed keys, write changed tags and answer 204', async () => {
      // Arrange
      ec2Mock.on(DescribeTagsCommand).resolves({
        Tags: [describedTag('Name', 'web'), describedTag('stage', 'dev')],
      });
      ec2Mock.on(DeleteTagsCommand).resolves({});
      ec2Mock.on(CreateTagsCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}`, 'PUT', {
        tags: [
          { key: 'Name', value: 'api' },
          { key: 'owner', value: 'me' },
        ],
      });

      // Assert
      expect(response).toEqual({ status: 204, body: null });
      expect(ec2Mock.commandCalls(DeleteTagsCommand)[0]?.args[0].input).toEqual({
        Resources: [INSTANCE_ID],
        Tags: [{ Key: 'stage' }],
      });
      expect(ec2Mock.commandCalls(CreateTagsCommand)[0]?.args[0].input).toEqual({
        Resources: [INSTANCE_ID],
        Tags: [
          { Key: 'Name', Value: 'api' },
          { Key: 'owner', Value: 'me' },
        ],
      });
    });

    it('should call neither CreateTags nor DeleteTags when nothing changed', async () => {
      // Arrange
      ec2Mock.on(DescribeTagsCommand).resolves({ Tags: [describedTag('Name', 'web')] });

      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}`, 'PUT', {
        tags: [{ key: 'Name', value: 'web' }],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(DeleteTagsCommand)).toHaveLength(0);
      expect(ec2Mock.commandCalls(CreateTagsCommand)).toHaveLength(0);
    });

    it('should leave tags alone that were added or changed after the page loaded', async () => {
      // Arrange
      ec2Mock.on(DescribeTagsCommand).resolves({
        Tags: [
          describedTag('Name', 'web'),
          describedTag('team', 'green'),
          describedTag('added-elsewhere', '1'),
        ],
      });
      ec2Mock.on(CreateTagsCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}`, 'PUT', {
        loaded: [
          { key: 'Name', value: 'web' },
          { key: 'team', value: 'blue' },
          { key: 'deleted-elsewhere', value: '1' },
        ],
        tags: [
          { key: 'Name', value: 'api' },
          { key: 'team', value: 'blue' },
        ],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(DeleteTagsCommand)).toHaveLength(0);
      expect(ec2Mock.commandCalls(CreateTagsCommand).map((call) => call.args[0].input)).toEqual([
        { Resources: [INSTANCE_ID], Tags: [{ Key: 'Name', Value: 'api' }] },
      ]);
    });

    it('should say that the resource is gone instead of reporting removed tags', async () => {
      // Arrange
      ec2Mock.on(DescribeTagsCommand).resolves({ Tags: [] });
      ec2Mock.on(CreateTagsCommand).rejects(
        Object.assign(new Error('The instance does not exist'), {
          name: 'InvalidInstanceID.NotFound',
          $metadata: { httpStatusCode: 400 },
        }),
      );

      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}`, 'PUT', {
        loaded: [{ key: 'Name', value: 'web' }],
        tags: [],
      });

      // Assert
      expect(response.status).toBe(404);
      expect(ec2Mock.commandCalls(CreateTagsCommand)[0]?.args[0].input.DryRun).toBe(true);
    });

    it('should accept that the tags to remove are gone already', async () => {
      // Arrange
      ec2Mock.on(DescribeTagsCommand).resolves({ Tags: [] });
      ec2Mock
        .on(CreateTagsCommand)
        .rejects(Object.assign(new Error('Would have succeeded'), { name: 'DryRunOperation' }));

      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}`, 'PUT', {
        loaded: [{ key: 'Name', value: 'web' }],
        tags: [],
      });

      // Assert
      expect(response.status).toBe(204);
    });

    it('should put deleted tags back when EC2 refuses the new ones', async () => {
      // Arrange
      ec2Mock.on(DescribeTagsCommand).resolves({ Tags: [describedTag('stage', 'dev')] });
      ec2Mock.on(DeleteTagsCommand).resolves({});
      ec2Mock
        .on(CreateTagsCommand)
        .rejectsOnce(
          Object.assign(new Error('Tag keys starting with aws: are reserved.'), {
            name: 'InvalidParameterValue',
            $metadata: { httpStatusCode: 400 },
          }),
        )
        .resolves({});

      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}`, 'PUT', {
        tags: [{ key: 'aws:x', value: '1' }],
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.commandCalls(CreateTagsCommand)[1]?.args[0].input).toEqual({
        Resources: [INSTANCE_ID],
        Tags: [{ Key: 'stage', Value: 'dev' }],
      });
    });

    it('should reject repeated keys before calling the emulator', async () => {
      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}`, 'PUT', {
        tags: [
          { key: 'Name', value: 'a' },
          { key: 'Name', value: 'b' },
        ],
      });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
      expect(ec2Mock.commandCalls(DescribeTagsCommand)).toHaveLength(0);
    });

    it('should pass an emulator error through the error mapper', async () => {
      // Arrange
      ec2Mock.on(DescribeTagsCommand).resolves({ Tags: [] });
      ec2Mock.on(CreateTagsCommand).rejects(
        Object.assign(new Error('The ID is malformed.'), {
          name: 'InvalidID',
          $metadata: { httpStatusCode: 400 },
        }),
      );

      // Act
      const response = await callRoutes(routes, `/${INSTANCE_ID}`, 'PUT', {
        tags: [{ key: 'Name', value: 'web' }],
      });

      // Assert
      expect(response).toEqual({
        status: 400,
        body: { error: { code: 'InvalidID', message: 'The ID is malformed.' } },
      });
    });
  });
});
