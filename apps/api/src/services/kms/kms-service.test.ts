import {
  CancelKeyDeletionCommand,
  CreateAliasCommand,
  CreateKeyCommand,
  DescribeKeyCommand,
  DisableKeyRotationCommand,
  EnableKeyRotationCommand,
  GetKeyLastUsageCommand,
  GetKeyPolicyCommand,
  GetKeyRotationStatusCommand,
  KMSClient,
  ListAliasesCommand,
  ListKeyRotationsCommand,
  ListKeysCommand,
  ListResourceTagsCommand,
  NotFoundException,
  PutKeyPolicyCommand,
  ScheduleKeyDeletionCommand,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-kms';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createKmsService, diffTags, toKeySummary } from './kms-service.js';

const kmsMock = mockClient(KMSClient);
const service = createKmsService({ getClient: () => new KMSClient({ region: 'us-east-1' }) });

const CUSTOMER_KEY_ID = '1234abcd-12ab-34cd-56ef-1234567890ab';
const AWS_KEY_ID = '0987dcba-09fe-87dc-65ba-ab0987654321';
const CREATED = new Date('2026-11-21T10:00:00.000Z');

function customerKey(overrides: Record<string, unknown> = {}) {
  return {
    KeyId: CUSTOMER_KEY_ID,
    Arn: `arn:aws:kms:us-east-1:000000000000:key/${CUSTOMER_KEY_ID}`,
    CreationDate: CREATED,
    Enabled: true,
    Description: 'Orders',
    KeyUsage: 'ENCRYPT_DECRYPT' as const,
    KeyState: 'Enabled' as const,
    Origin: 'AWS_KMS' as const,
    KeyManager: 'CUSTOMER' as const,
    KeySpec: 'SYMMETRIC_DEFAULT' as const,
    MultiRegion: false,
    CurrentKeyMaterialId: 'a'.repeat(64),
    ...overrides,
  };
}

const awsKey = customerKey({
  KeyId: AWS_KEY_ID,
  Arn: `arn:aws:kms:us-east-1:000000000000:key/${AWS_KEY_ID}`,
  KeyManager: 'AWS',
  Description: '',
});

beforeEach(() => {
  kmsMock.reset();
});

describe('toKeySummary', () => {
  it('should map the key metadata and keep the aliases it is given', () => {
    // Act
    const summary = toKeySummary(customerKey({ DeletionDate: CREATED }), ['orders']);

    // Assert
    expect(summary).toEqual({
      keyId: CUSTOMER_KEY_ID,
      arn: `arn:aws:kms:us-east-1:000000000000:key/${CUSTOMER_KEY_ID}`,
      aliases: ['orders'],
      keyState: 'Enabled',
      keyManager: 'CUSTOMER',
      keySpec: 'SYMMETRIC_DEFAULT',
      keyUsage: 'ENCRYPT_DECRYPT',
      origin: 'AWS_KMS',
      description: 'Orders',
      creationDate: '2026-11-21T10:00:00.000Z',
      deletionDate: '2026-11-21T10:00:00.000Z',
      multiRegion: false,
      currentKeyMaterialId: 'a'.repeat(64),
    });
  });
});

describe('diffTags', () => {
  it('should list removed keys and only the tags that changed', () => {
    // Act
    const diff = diffTags({ team: 'a', env: 'dev' }, { team: 'b', owner: 'me' });

    // Assert
    expect(diff).toEqual({ removedKeys: ['env'], changedTags: { team: 'b', owner: 'me' } });
  });
});

describe('createKmsService', () => {
  describe('listKeys', () => {
    beforeEach(() => {
      kmsMock.on(ListKeysCommand).resolves({
        Keys: [{ KeyId: CUSTOMER_KEY_ID }, { KeyId: AWS_KEY_ID }, { KeyId: 'gone' }],
      });
      kmsMock.on(ListAliasesCommand).resolves({
        Aliases: [
          { AliasName: 'alias/orders', TargetKeyId: CUSTOMER_KEY_ID },
          { AliasName: 'alias/orders/backup', TargetKeyId: CUSTOMER_KEY_ID },
          { AliasName: 'alias/aws/rds', TargetKeyId: AWS_KEY_ID },
          { AliasName: 'alias/aws/sns' },
        ],
      });
      kmsMock.on(DescribeKeyCommand, { KeyId: CUSTOMER_KEY_ID }).resolves({
        KeyMetadata: customerKey(),
      });
      kmsMock.on(DescribeKeyCommand, { KeyId: AWS_KEY_ID }).resolves({ KeyMetadata: awsKey });
      kmsMock
        .on(DescribeKeyCommand, { KeyId: 'gone' })
        .rejects(new NotFoundException({ message: 'gone', $metadata: {} }));
    });

    it('should list customer managed keys with their aliases and skip keys that disappeared', async () => {
      // Act
      const keys = await service.listKeys('CUSTOMER');

      // Assert
      expect(keys.map((key) => [key.keyId, key.aliases])).toEqual([
        [CUSTOMER_KEY_ID, ['orders', 'orders/backup']],
      ]);
    });

    it('should list AWS managed keys only when asked for them', async () => {
      // Act
      const keys = await service.listKeys('AWS');

      // Assert
      expect(keys.map((key) => [key.keyId, key.aliases])).toEqual([[AWS_KEY_ID, ['aws/rds']]]);
    });

    it('should count the customer managed keys for the dashboard', async () => {
      // Act
      const count = await service.countCustomerManagedKeys();

      // Assert
      expect(count).toBe(1);
    });
  });

  describe('getKey', () => {
    it('should add the aliases and report no last use when KMS has no record', async () => {
      // Arrange
      kmsMock.on(DescribeKeyCommand).resolves({ KeyMetadata: customerKey() });
      kmsMock.on(ListAliasesCommand, { KeyId: CUSTOMER_KEY_ID }).resolves({
        Aliases: [{ AliasName: 'alias/orders', TargetKeyId: CUSTOMER_KEY_ID }],
      });
      kmsMock.on(GetKeyLastUsageCommand).resolves({ KeyLastUsage: {} });

      // Act
      const key = await service.getKey(CUSTOMER_KEY_ID);

      // Assert
      expect(key.aliases).toEqual(['orders']);
      expect(key.lastUsed).toBeNull();
    });

    it('should report the last use when KMS has one', async () => {
      // Arrange
      kmsMock.on(DescribeKeyCommand).resolves({ KeyMetadata: customerKey() });
      kmsMock.on(ListAliasesCommand).resolves({ Aliases: [] });
      kmsMock
        .on(GetKeyLastUsageCommand)
        .resolves({ KeyLastUsage: { Timestamp: CREATED, Operation: 'Decrypt' } });

      // Act
      const key = await service.getKey(CUSTOMER_KEY_ID);

      // Assert
      expect(key.lastUsed).toEqual({ date: '2026-11-21T10:00:00.000Z', operation: 'Decrypt' });
    });

    it('should show no last use when the emulator does not implement GetKeyLastUsage', async () => {
      // Arrange
      kmsMock.on(DescribeKeyCommand).resolves({ KeyMetadata: customerKey() });
      kmsMock.on(ListAliasesCommand).resolves({ Aliases: [] });
      kmsMock.on(GetKeyLastUsageCommand).rejects(
        Object.assign(new Error('not implemented'), {
          name: 'NotImplemented',
          $metadata: { httpStatusCode: 501 },
        }),
      );

      // Act
      const key = await service.getKey(CUSTOMER_KEY_ID);

      // Assert
      expect(key.lastUsed).toBeNull();
    });
  });

  describe('createKey', () => {
    const input = {
      alias: 'orders',
      description: 'Orders',
      tags: { team: 'payments' },
      policy: '{"Version":"2012-10-17","Statement":[]}',
    };

    it('should create a default symmetric key, then its alias', async () => {
      // Arrange
      kmsMock.on(ListAliasesCommand).resolves({ Aliases: [] });
      kmsMock.on(CreateKeyCommand).resolves({ KeyMetadata: customerKey() });
      kmsMock.on(CreateAliasCommand).resolves({});

      // Act
      const key = await service.createKey(input);

      // Assert
      expect(kmsMock.commandCalls(CreateKeyCommand)[0]?.args[0].input).toEqual({
        Description: 'Orders',
        Policy: input.policy,
        KeySpec: 'SYMMETRIC_DEFAULT',
        KeyUsage: 'ENCRYPT_DECRYPT',
        Origin: 'AWS_KMS',
        MultiRegion: false,
        Tags: [{ TagKey: 'team', TagValue: 'payments' }],
      });
      expect(kmsMock.commandCalls(CreateAliasCommand)[0]?.args[0].input).toEqual({
        AliasName: 'alias/orders',
        TargetKeyId: CUSTOMER_KEY_ID,
      });
      expect(key.aliases).toEqual(['orders']);
    });

    it('should refuse a taken alias before it creates a key', async () => {
      // Arrange
      kmsMock.on(ListAliasesCommand).resolves({
        Aliases: [{ AliasName: 'alias/orders', TargetKeyId: AWS_KEY_ID }],
      });

      // Act
      const result = service.createKey(input);

      // Assert
      await expect(result).rejects.toMatchObject({ name: 'AlreadyExistsException' });
      expect(kmsMock.commandCalls(CreateKeyCommand)).toHaveLength(0);
    });
  });

  describe('policies and tags', () => {
    it('should read and write the default policy', async () => {
      // Arrange
      kmsMock.on(GetKeyPolicyCommand).resolves({ Policy: '{}' });
      kmsMock.on(PutKeyPolicyCommand).resolves({});

      // Act
      const policy = await service.getPolicy(CUSTOMER_KEY_ID);
      await service.putPolicy(CUSTOMER_KEY_ID, '{"Version":"2012-10-17"}');

      // Assert
      expect(policy).toBe('{}');
      expect(kmsMock.commandCalls(GetKeyPolicyCommand)[0]?.args[0].input.PolicyName).toBe(
        'default',
      );
      expect(kmsMock.commandCalls(PutKeyPolicyCommand)[0]?.args[0].input).toEqual({
        KeyId: CUSTOMER_KEY_ID,
        PolicyName: 'default',
        Policy: '{"Version":"2012-10-17"}',
      });
    });

    it('should untag removed keys and tag changed ones', async () => {
      // Arrange
      kmsMock.on(ListResourceTagsCommand).resolves({
        Tags: [
          { TagKey: 'team', TagValue: 'a' },
          { TagKey: 'env', TagValue: 'dev' },
        ],
      });
      kmsMock.on(UntagResourceCommand).resolves({});
      kmsMock.on(TagResourceCommand).resolves({});

      // Act
      await service.putTags(CUSTOMER_KEY_ID, { team: 'b' });

      // Assert
      expect(kmsMock.commandCalls(UntagResourceCommand)[0]?.args[0].input.TagKeys).toEqual(['env']);
      expect(kmsMock.commandCalls(TagResourceCommand)[0]?.args[0].input.Tags).toEqual([
        { TagKey: 'team', TagValue: 'b' },
      ]);
    });

    it('should call neither tag operation when nothing changed', async () => {
      // Arrange
      kmsMock.on(ListResourceTagsCommand).resolves({ Tags: [{ TagKey: 'team', TagValue: 'a' }] });

      // Act
      await service.putTags(CUSTOMER_KEY_ID, { team: 'a' });

      // Assert
      expect(kmsMock.commandCalls(UntagResourceCommand)).toHaveLength(0);
      expect(kmsMock.commandCalls(TagResourceCommand)).toHaveLength(0);
    });
  });

  describe('rotation', () => {
    it('should combine the rotation status with the rotations list', async () => {
      // Arrange
      kmsMock.on(GetKeyRotationStatusCommand).resolves({
        KeyRotationEnabled: true,
        RotationPeriodInDays: 90,
        NextRotationDate: CREATED,
      });
      kmsMock.on(ListKeyRotationsCommand).resolves({
        Rotations: [
          {
            KeyMaterialId: 'b'.repeat(64),
            KeyMaterialState: 'CURRENT',
            RotationDate: CREATED,
            RotationType: 'ON_DEMAND',
          },
        ],
      });

      // Act
      const rotation = await service.getRotation(CUSTOMER_KEY_ID);

      // Assert
      expect(rotation).toEqual({
        enabled: true,
        periodInDays: 90,
        nextRotationDate: '2026-11-21T10:00:00.000Z',
        onDemandRotationStartDate: null,
        rotations: [
          {
            keyMaterialId: 'b'.repeat(64),
            keyMaterialState: 'CURRENT',
            rotationDate: '2026-11-21T10:00:00.000Z',
            rotationType: 'ON_DEMAND',
          },
        ],
      });
    });

    it('should always send the period when rotation is turned on', async () => {
      // Arrange
      kmsMock.on(EnableKeyRotationCommand).resolves({});

      // Act
      await service.putRotation(CUSTOMER_KEY_ID, { enabled: true, periodInDays: 180 });

      // Assert
      expect(kmsMock.commandCalls(EnableKeyRotationCommand)[0]?.args[0].input).toEqual({
        KeyId: CUSTOMER_KEY_ID,
        RotationPeriodInDays: 180,
      });
    });

    it('should disable rotation when it is turned off', async () => {
      // Arrange
      kmsMock.on(DisableKeyRotationCommand).resolves({});

      // Act
      await service.putRotation(CUSTOMER_KEY_ID, { enabled: false, periodInDays: 365 });

      // Assert
      expect(kmsMock.commandCalls(DisableKeyRotationCommand)).toHaveLength(1);
      expect(kmsMock.commandCalls(EnableKeyRotationCommand)).toHaveLength(0);
    });
  });

  describe('deletion', () => {
    it('should answer the deletion date and window', async () => {
      // Arrange
      kmsMock.on(ScheduleKeyDeletionCommand).resolves({
        DeletionDate: CREATED,
        PendingWindowInDays: 7,
        KeyState: 'PendingDeletion',
      });

      // Act
      const deletion = await service.scheduleDeletion(CUSTOMER_KEY_ID, 7);

      // Assert
      expect(deletion).toEqual({
        deletionDate: '2026-11-21T10:00:00.000Z',
        pendingWindowInDays: 7,
      });
    });

    it('should cancel a scheduled deletion', async () => {
      // Arrange
      kmsMock.on(CancelKeyDeletionCommand).resolves({ KeyId: CUSTOMER_KEY_ID });

      // Act
      await service.cancelDeletion(CUSTOMER_KEY_ID);

      // Assert
      expect(kmsMock.commandCalls(CancelKeyDeletionCommand)[0]?.args[0].input).toEqual({
        KeyId: CUSTOMER_KEY_ID,
      });
    });
  });

  describe('aliases', () => {
    it('should create an alias and answer it with its ARN', async () => {
      // Arrange
      kmsMock.on(CreateAliasCommand).resolves({});
      kmsMock.on(ListAliasesCommand, { KeyId: CUSTOMER_KEY_ID }).resolves({
        Aliases: [
          {
            AliasName: 'alias/orders',
            AliasArn: 'arn:aws:kms:us-east-1:000000000000:alias/orders',
            TargetKeyId: CUSTOMER_KEY_ID,
            CreationDate: CREATED,
          },
        ],
      });

      // Act
      const alias = await service.createAlias(CUSTOMER_KEY_ID, 'orders');

      // Assert
      expect(alias).toEqual({
        name: 'orders',
        arn: 'arn:aws:kms:us-east-1:000000000000:alias/orders',
        creationDate: '2026-11-21T10:00:00.000Z',
      });
      expect(kmsMock.commandCalls(CreateAliasCommand)[0]?.args[0].input.AliasName).toBe(
        'alias/orders',
      );
    });
  });
});
