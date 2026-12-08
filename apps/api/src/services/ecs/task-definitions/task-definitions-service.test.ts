import {
  DeleteTaskDefinitionsCommand,
  DescribeTaskDefinitionCommand,
  ECSClient,
  ListTagsForResourceCommand,
  ListTaskDefinitionFamiliesCommand,
  ListTaskDefinitionsCommand,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-ecs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestEcsContext } from '../ecs-test-context.js';
import {
  deleteTaskDefinition,
  getTaskDefinition,
  listRevisions,
  listTaskDefinitionFamilies,
  revisionOfArn,
  setTaskDefinitionTags,
} from './task-definitions-service.js';

const ecsMock = mockClient(ECSClient);
const context = createTestEcsContext();
const ARN_PREFIX = 'arn:aws:ecs:us-east-1:000000000000:task-definition';

function arn(family: string, revision: number): string {
  return `${ARN_PREFIX}/${family}:${revision}`;
}

beforeEach(() => {
  ecsMock.reset();
});

describe('revisionOfArn', () => {
  it('should read the revision number at the end of the ARN', () => {
    expect(revisionOfArn(arn('web-app', 12))).toBe(12);
  });
});

describe('listTaskDefinitionFamilies', () => {
  it('should report the newest revision of each family with its status and newest active one', async () => {
    // Arrange
    ecsMock.on(ListTaskDefinitionFamiliesCommand).resolves({ families: ['web'] });
    ecsMock
      .on(ListTaskDefinitionsCommand, { familyPrefix: 'web', status: 'ACTIVE' })
      .resolves({ taskDefinitionArns: [arn('web', 2)] })
      .on(ListTaskDefinitionsCommand, { familyPrefix: 'web', status: 'INACTIVE' })
      .resolves({ taskDefinitionArns: [arn('web', 3)] })
      .on(ListTaskDefinitionsCommand, { familyPrefix: 'web', status: 'DELETE_IN_PROGRESS' })
      .resolves({ taskDefinitionArns: [] });

    // Act
    const families = await listTaskDefinitionFamilies(context, 'ACTIVE');

    // Assert
    expect(families).toEqual([
      { family: 'web', latestRevision: 3, status: 'INACTIVE', latestActiveRevision: 2 },
    ]);
    expect(ecsMock.commandCalls(ListTaskDefinitionFamiliesCommand)[0]?.args[0].input).toEqual({
      status: 'ACTIVE',
      nextToken: undefined,
    });
  });

  it('should list a family whose revisions were all deleted with its deleted revision', async () => {
    ecsMock.on(ListTaskDefinitionFamiliesCommand).resolves({ families: ['gone'] });
    ecsMock
      .on(ListTaskDefinitionsCommand)
      .resolves({ taskDefinitionArns: [] })
      .on(ListTaskDefinitionsCommand, { status: 'DELETE_IN_PROGRESS' })
      .resolves({ taskDefinitionArns: [arn('gone', 4)] });

    const families = await listTaskDefinitionFamilies(context, 'INACTIVE');

    expect(families).toEqual([
      {
        family: 'gone',
        latestRevision: 4,
        status: 'DELETE_IN_PROGRESS',
        latestActiveRevision: null,
      },
    ]);
  });

  it('should follow the family pages and leave out families without any revision', async () => {
    ecsMock
      .on(ListTaskDefinitionFamiliesCommand)
      .resolvesOnce({ families: ['first'], nextToken: 'page-2' })
      .resolvesOnce({ families: ['second'] });
    ecsMock
      .on(ListTaskDefinitionsCommand)
      .resolves({ taskDefinitionArns: [] })
      .on(ListTaskDefinitionsCommand, { familyPrefix: 'second', status: 'ACTIVE' })
      .resolves({ taskDefinitionArns: [arn('second', 1)] });

    const families = await listTaskDefinitionFamilies(context, 'ALL');

    expect(families.map((summary) => summary.family)).toEqual(['second']);
    expect(ecsMock.commandCalls(ListTaskDefinitionFamiliesCommand)).toHaveLength(2);
  });
});

describe('listRevisions', () => {
  it('should merge the revisions of every status newest first with their dates', async () => {
    // Arrange
    ecsMock
      .on(ListTaskDefinitionsCommand)
      .resolves({ taskDefinitionArns: [] })
      .on(ListTaskDefinitionsCommand, { status: 'ACTIVE' })
      .resolves({ taskDefinitionArns: [arn('web', 3), arn('web', 1)] })
      .on(ListTaskDefinitionsCommand, { status: 'INACTIVE' })
      .resolves({ taskDefinitionArns: [arn('web', 2)] });
    ecsMock
      .on(DescribeTaskDefinitionCommand)
      .callsFake(({ taskDefinition }: { taskDefinition: string }) => {
        const revision = revisionOfArn(taskDefinition);
        return {
          taskDefinition: {
            revision,
            status: revision === 2 ? 'INACTIVE' : 'ACTIVE',
            registeredAt: new Date(`2026-12-0${revision}T10:00:00Z`),
            deregisteredAt: revision === 2 ? new Date('2026-12-05T10:00:00Z') : undefined,
          },
        };
      });

    // Act
    const revisions = await listRevisions(context, 'web');

    // Assert
    expect(revisions).toEqual([
      {
        revision: 3,
        status: 'ACTIVE',
        taskDefinitionArn: arn('web', 3),
        registeredAt: '2026-12-03T10:00:00.000Z',
        deregisteredAt: null,
      },
      {
        revision: 2,
        status: 'INACTIVE',
        taskDefinitionArn: arn('web', 2),
        registeredAt: '2026-12-02T10:00:00.000Z',
        deregisteredAt: '2026-12-05T10:00:00.000Z',
      },
      {
        revision: 1,
        status: 'ACTIVE',
        taskDefinitionArn: arn('web', 1),
        registeredAt: '2026-12-01T10:00:00.000Z',
        deregisteredAt: null,
      },
    ]);
  });

  it('should answer not found for a family without revisions', async () => {
    ecsMock.on(ListTaskDefinitionsCommand).resolves({ taskDefinitionArns: [] });

    await expect(listRevisions(context, 'missing')).rejects.toMatchObject({
      name: 'TaskDefinitionNotFound',
      $metadata: { httpStatusCode: 404 },
    });
  });
});

describe('getTaskDefinition', () => {
  it('should describe family:revision with its tags as a map', async () => {
    ecsMock.on(DescribeTaskDefinitionCommand).resolves({
      taskDefinition: { family: 'web', revision: 2 },
      tags: [{ key: 'team', value: 'blue' }],
    });

    const detail = await getTaskDefinition(context, 'web', 2);

    expect(detail).toEqual({
      taskDefinition: { family: 'web', revision: 2 },
      tags: { team: 'blue' },
    });
    expect(ecsMock.commandCalls(DescribeTaskDefinitionCommand)[0]?.args[0].input).toEqual({
      taskDefinition: 'web:2',
      include: ['TAGS'],
    });
  });
});

describe('deleteTaskDefinition', () => {
  it('should succeed when the revision is DELETE_IN_PROGRESS', async () => {
    ecsMock.on(DeleteTaskDefinitionsCommand).resolves({
      taskDefinitions: [{ revision: 1, status: 'DELETE_IN_PROGRESS' }],
      failures: [],
    });

    await expect(deleteTaskDefinition(context, 'web', 1)).resolves.toBeUndefined();
  });

  it('should turn the failure for an active revision into a conflict', async () => {
    const reason =
      'The specified task definition is still in ACTIVE status. Please deregister the target and try again.';
    ecsMock
      .on(DeleteTaskDefinitionsCommand)
      .resolves({ failures: [{ arn: arn('web', 1), reason }] });

    await expect(deleteTaskDefinition(context, 'web', 1)).rejects.toMatchObject({
      message: reason,
      $metadata: { httpStatusCode: 409 },
    });
  });

  it('should turn the MISSING failure into not found', async () => {
    ecsMock
      .on(DeleteTaskDefinitionsCommand)
      .resolves({ failures: [{ arn: arn('web', 9), reason: 'MISSING' }] });

    await expect(deleteTaskDefinition(context, 'web', 9)).rejects.toMatchObject({
      $metadata: { httpStatusCode: 404 },
    });
  });
});

describe('setTaskDefinitionTags', () => {
  it('should remove dropped keys and set new or changed values on the revision ARN', async () => {
    // Arrange
    ecsMock
      .on(DescribeTaskDefinitionCommand)
      .resolves({ taskDefinition: { taskDefinitionArn: arn('web', 1) } });
    ecsMock.on(ListTagsForResourceCommand).resolves({
      tags: [
        { key: 'keep', value: 'same' },
        { key: 'drop', value: 'x' },
        { key: 'change', value: 'old' },
      ],
    });

    // Act
    await setTaskDefinitionTags(context, 'web', 1, { keep: 'same', change: 'new', add: 'y' });

    // Assert
    expect(ecsMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
      resourceArn: arn('web', 1),
      tagKeys: ['drop'],
    });
    expect(ecsMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
      resourceArn: arn('web', 1),
      tags: [
        { key: 'change', value: 'new' },
        { key: 'add', value: 'y' },
      ],
    });
  });

  it('should make no tag calls when nothing changed', async () => {
    ecsMock
      .on(DescribeTaskDefinitionCommand)
      .resolves({ taskDefinition: { taskDefinitionArn: arn('web', 1) } });
    ecsMock.on(ListTagsForResourceCommand).resolves({ tags: [{ key: 'a', value: '1' }] });

    await setTaskDefinitionTags(context, 'web', 1, { a: '1' });

    expect(ecsMock.commandCalls(UntagResourceCommand)).toHaveLength(0);
    expect(ecsMock.commandCalls(TagResourceCommand)).toHaveLength(0);
  });
});
