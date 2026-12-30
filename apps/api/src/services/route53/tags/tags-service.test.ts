import {
  ChangeTagsForResourceCommand,
  ListTagsForResourceCommand,
  ListTagsForResourcesCommand,
  Route53Client,
} from '@aws-sdk/client-route-53';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTagsService } from './tags-service.js';

const route53Mock = mockClient(Route53Client);
const service = createTagsService(() => new Route53Client({}));

function storeTags(tags: Record<string, string>): void {
  route53Mock.on(ListTagsForResourceCommand).resolves({
    ResourceTagSet: {
      ResourceId: 'Z1',
      Tags: Object.entries(tags).map(([Key, Value]) => ({ Key, Value })),
    },
  });
}

function sentTagChanges() {
  return route53Mock.commandCalls(ChangeTagsForResourceCommand).map((call) => {
    const { AddTags, RemoveTagKeys } = call.args[0].input;
    return { added: AddTags?.map((tag) => tag.Key), removed: RemoveTagKeys };
  });
}

beforeEach(() => {
  route53Mock.reset();
});

describe('saveTags', () => {
  it('should send only the changed tags and keep one that was added elsewhere', async () => {
    // Arrange
    storeTags({ team: 'web', stage: 'test', owner: 'elsewhere' });

    // Act
    await service.saveTags('hostedzone', 'Z1', {
      tags: { team: 'shop' },
      loaded: { team: 'web', stage: 'test' },
    });

    // Assert
    expect(sentTagChanges()).toEqual([{ added: ['team'], removed: ['stage'] }]);
  });

  it('should send at most 10 tags in one call', async () => {
    // Arrange
    storeTags({});
    const tags = Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`k${index}`, 'v']));

    // Act
    await service.saveTags('hostedzone', 'Z1', { tags, loaded: {} });

    // Assert
    expect(sentTagChanges().map((change) => change.added?.length)).toEqual([10, 2]);
  });

  it('should take the first call back when the second one is refused', async () => {
    // Arrange
    storeTags({ k0: 'old' });
    route53Mock
      .on(ChangeTagsForResourceCommand)
      .resolvesOnce({})
      .rejectsOnce(new Error('at most 50 tags'))
      .resolves({});
    const tags = Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`k${index}`, 'v']));

    // Act
    const saving = service.saveTags('hostedzone', 'Z1', { tags, loaded: { k0: 'old' } });

    // Assert
    await expect(saving).rejects.toThrow('at most 50 tags');
    expect(sentTagChanges().slice(2)).toEqual([
      { added: undefined, removed: Array.from({ length: 9 }, (_, index) => `k${index + 1}`) },
      { added: ['k0'], removed: undefined },
    ]);
  });
});

describe('readTagsOf', () => {
  it('should ask for at most 10 resources at once', async () => {
    // Arrange
    route53Mock.on(ListTagsForResourcesCommand).callsFake((input: { ResourceIds: string[] }) => ({
      ResourceTagSets: input.ResourceIds.map((ResourceId) => ({
        ResourceId,
        Tags: [{ Key: 'Name', Value: `check ${ResourceId}` }],
      })),
    }));
    const ids = Array.from({ length: 11 }, (_, index) => String(index));

    // Act
    const tags = await service.readTagsOf('healthcheck', ids);

    // Assert
    expect(route53Mock.commandCalls(ListTagsForResourcesCommand)).toHaveLength(2);
    expect(tags.get('10')).toEqual({ Name: 'check 10' });
  });
});
