import {
  ECSClient,
  ListTagsForResourceCommand,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-ecs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestEcsContext } from './ecs-test-context.js';
import {
  arnName,
  chunk,
  conflict,
  ecsNameSchema,
  fromSdkNetwork,
  fromSdkStrategy,
  fromSdkTags,
  notFound,
  replaceTags,
  tagMapSchema,
  taskDefinitionName,
  toIso,
  toOptionalSdkTags,
  toSdkCompute,
  toSdkNetwork,
  toSdkTags,
} from './ecs-common.js';

const ecsMock = mockClient(ECSClient);
const RESOURCE_ARN = 'arn:aws:ecs:us-east-1:000000000000:task/lc-ecs-cl/0123456789abcdef';

describe('ecs-common', () => {
  beforeEach(() => {
    ecsMock.reset();
  });

  describe('replaceTags', () => {
    it('should remove dropped user tags, write the new set and keep aws: tags untouched', async () => {
      // Arrange
      ecsMock.on(ListTagsForResourceCommand).resolves({
        tags: [
          { key: 'keep', value: 'old' },
          { key: 'drop', value: 'x' },
          { key: 'aws:ecs:clusterName', value: 'lc-ecs-cl' },
        ],
      });
      ecsMock.on(UntagResourceCommand).resolves({});
      ecsMock.on(TagResourceCommand).resolves({});

      // Act
      await replaceTags(createTestEcsContext(), RESOURCE_ARN, {
        keep: 'new',
        'aws:ecs:serviceName': 'ignored',
      });

      // Assert
      expect(ecsMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
        resourceArn: RESOURCE_ARN,
        tagKeys: ['drop'],
      });
      expect(ecsMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
        resourceArn: RESOURCE_ARN,
        tags: [{ key: 'keep', value: 'new' }],
      });
    });

    it('should only untag when the new set is empty', async () => {
      // Arrange
      ecsMock.on(ListTagsForResourceCommand).resolves({ tags: [{ key: 'team', value: 'ecs' }] });
      ecsMock.on(UntagResourceCommand).resolves({});

      // Act
      await replaceTags(createTestEcsContext(), RESOURCE_ARN, {});

      // Assert
      expect(ecsMock.commandCalls(UntagResourceCommand)).toHaveLength(1);
      expect(ecsMock.commandCalls(TagResourceCommand)).toHaveLength(0);
    });

    it('should send nothing but the list when the resource has no tags and none are given', async () => {
      ecsMock.on(ListTagsForResourceCommand).resolves({});

      await replaceTags(createTestEcsContext(), RESOURCE_ARN, {});

      expect(ecsMock.commandCalls(UntagResourceCommand)).toHaveLength(0);
      expect(ecsMock.commandCalls(TagResourceCommand)).toHaveLength(0);
    });
  });

  describe('toSdkCompute', () => {
    it('should send the capacity provider strategy instead of the launch type when given', () => {
      // Arrange
      const strategy = [{ capacityProvider: 'FARGATE_SPOT', weight: 1, base: 0 }];

      // Act
      const compute = toSdkCompute({
        launchType: 'FARGATE',
        capacityProviderStrategy: strategy,
        platformVersion: 'LATEST',
      });

      // Assert
      expect(compute).toEqual({ capacityProviderStrategy: strategy, platformVersion: 'LATEST' });
    });

    it('should send the launch type when the strategy is missing or empty', () => {
      expect(toSdkCompute({ launchType: 'FARGATE' })).toEqual({
        launchType: 'FARGATE',
        platformVersion: undefined,
      });
      expect(toSdkCompute({ launchType: 'FARGATE', capacityProviderStrategy: [] })).toEqual({
        launchType: 'FARGATE',
        platformVersion: undefined,
      });
    });

    it('should send neither when nothing is chosen, so the cluster default applies', () => {
      expect(toSdkCompute({})).toEqual({ launchType: undefined, platformVersion: undefined });
    });
  });

  describe('network mapping', () => {
    it('should map the form settings to awsvpcConfiguration', () => {
      // Act
      const network = toSdkNetwork({
        subnets: ['subnet-1', 'subnet-2'],
        securityGroups: ['sg-1'],
        assignPublicIp: true,
      });

      // Assert
      expect(network).toEqual({
        awsvpcConfiguration: {
          subnets: ['subnet-1', 'subnet-2'],
          securityGroups: ['sg-1'],
          assignPublicIp: 'ENABLED',
        },
      });
    });

    it('should leave security groups out when none are chosen and disable the public IP', () => {
      const network = toSdkNetwork({
        subnets: ['subnet-1'],
        securityGroups: [],
        assignPublicIp: false,
      });

      expect(network.awsvpcConfiguration).toEqual({
        subnets: ['subnet-1'],
        securityGroups: undefined,
        assignPublicIp: 'DISABLED',
      });
    });

    it('should read awsvpcConfiguration back, and null without one', () => {
      // Act
      const settings = fromSdkNetwork({
        awsvpcConfiguration: { subnets: ['subnet-1'], assignPublicIp: 'ENABLED' },
      });

      // Assert
      expect(settings).toEqual({ subnets: ['subnet-1'], securityGroups: [], assignPublicIp: true });
      expect(fromSdkNetwork(undefined)).toBeNull();
      expect(fromSdkNetwork({})).toBeNull();
    });
  });

  describe('small mappers', () => {
    it('should take names from ARNs', () => {
      expect(arnName(RESOURCE_ARN)).toBe('0123456789abcdef');
      expect(arnName(undefined)).toBe('');
      expect(taskDefinitionName('arn:aws:ecs:us-east-1:000000000000:task-definition/web:3')).toBe(
        'web:3',
      );
      expect(taskDefinitionName(undefined)).toBeNull();
    });

    it('should convert tags both ways and drop an empty list for create calls', () => {
      expect(fromSdkTags([{ key: 'a', value: '1' }, { key: 'b' }])).toEqual({ a: '1', b: '' });
      expect(fromSdkTags(undefined)).toEqual({});
      expect(toSdkTags({ a: '1' })).toEqual([{ key: 'a', value: '1' }]);
      expect(toOptionalSdkTags({})).toBeUndefined();
      expect(toOptionalSdkTags({ a: '1' })).toEqual([{ key: 'a', value: '1' }]);
    });

    it('should default missing strategy fields to zero', () => {
      expect(fromSdkStrategy([{ capacityProvider: 'FARGATE' }])).toEqual([
        { capacityProvider: 'FARGATE', weight: 0, base: 0 },
      ]);
      expect(fromSdkStrategy(undefined)).toEqual([]);
    });

    it('should split lists into chunks and format dates', () => {
      expect(chunk([1, 2, 3], 2)).toEqual([[1, 2], [3]]);
      expect(chunk([], 2)).toEqual([]);
      expect(toIso(new Date('2026-12-08T10:00:00.000Z'))).toBe('2026-12-08T10:00:00.000Z');
      expect(toIso(undefined)).toBeNull();
    });

    it('should build errors the global handler maps to 404 and 409', () => {
      expect(notFound('XNotFoundException', 'gone')).toMatchObject({
        name: 'XNotFoundException',
        message: 'gone',
        $metadata: { httpStatusCode: 404 },
      });
      expect(conflict('XExistsException', 'taken')).toMatchObject({
        $metadata: { httpStatusCode: 409 },
      });
    });
  });

  describe('schemas', () => {
    it('should accept cluster names of letters, digits, hyphens and underscores only', () => {
      expect(ecsNameSchema.safeParse('lc-ecs_cl-1').success).toBe(true);
      expect(ecsNameSchema.safeParse('bad name!').success).toBe(false);
      expect(ecsNameSchema.safeParse('').success).toBe(false);
      expect(ecsNameSchema.safeParse('a'.repeat(256)).success).toBe(false);
    });

    it('should refuse more than 50 tags and empty keys', () => {
      const fiftyOne = Object.fromEntries(
        Array.from({ length: 51 }, (_item, index) => [`k${index}`, '']),
      );

      expect(tagMapSchema.safeParse(fiftyOne).success).toBe(false);
      expect(tagMapSchema.safeParse({ ' ': 'x' }).success).toBe(false);
      expect(tagMapSchema.safeParse({ team: 'ecs' }).success).toBe(true);
    });
  });
});
