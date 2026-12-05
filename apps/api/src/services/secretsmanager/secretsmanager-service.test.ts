import {
  CreateSecretCommand,
  DeleteSecretCommand,
  DescribeSecretCommand,
  GetSecretValueCommand,
  ListSecretVersionIdsCommand,
  ListSecretsCommand,
  MalformedPolicyDocumentException,
  RotateSecretCommand,
  SecretsManagerClient,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateSecretCommand,
  ValidateResourcePolicyCommand,
} from '@aws-sdk/client-secrets-manager';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createSecretsManagerService,
  diffTags,
  toSecretDetail,
  toSecretSummary,
} from './secretsmanager-service.js';

const smMock = mockClient(SecretsManagerClient);
const ARN = 'arn:aws:secretsmanager:us-east-1:000000000000:secret:app/db-AbCdEf';
const service = createSecretsManagerService({
  getClient: () => new SecretsManagerClient({ region: 'us-east-1' }),
});

beforeEach(() => {
  smMock.reset();
});

describe('toSecretSummary', () => {
  it('should map the list entry with tags as a map and ISO dates', () => {
    // Act
    const summary = toSecretSummary({
      ARN,
      Name: 'app/db',
      CreatedDate: new Date('2026-11-21T08:47:08.427Z'),
      LastAccessedDate: new Date('2026-11-21T00:00:00.000Z'),
      OwningService: 'rds',
      Tags: [{ Key: 'team', Value: 'lc' }],
    });

    // Assert
    expect(summary).toEqual({
      arn: ARN,
      name: 'app/db',
      description: '',
      createdDate: '2026-11-21T08:47:08.427Z',
      lastAccessedDate: '2026-11-21T00:00:00.000Z',
      lastChangedDate: null,
      deletedDate: null,
      owningService: 'rds',
      primaryRegion: null,
      rotationEnabled: false,
      tags: { team: 'lc' },
    });
  });
});

describe('toSecretDetail', () => {
  it('should map rotation rules, replicas and version stages', () => {
    // Act
    const detail = toSecretDetail({
      ARN,
      Name: 'app/db',
      KmsKeyId: 'alias/custom',
      RotationEnabled: true,
      RotationLambdaARN: 'arn:aws:lambda:us-east-1:000000000000:function:rotate',
      RotationRules: { ScheduleExpression: 'rate(10 days)', Duration: '3h' },
      NextRotationDate: new Date('2026-12-01T08:00:00.000Z'),
      ReplicationStatus: [{ Region: 'eu-west-1', Status: 'InSync', StatusMessage: 'ok' }],
      VersionIdsToStages: { v1: ['AWSCURRENT'] },
      $metadata: {},
    });

    // Assert
    expect(detail.kmsKeyId).toBe('alias/custom');
    expect(detail.rotation).toEqual({
      enabled: true,
      lambdaArn: 'arn:aws:lambda:us-east-1:000000000000:function:rotate',
      automaticallyAfterDays: null,
      scheduleExpression: 'rate(10 days)',
      duration: '3h',
      lastRotatedDate: null,
      nextRotationDate: '2026-12-01T08:00:00.000Z',
    });
    expect(detail.replicas).toEqual([
      {
        region: 'eu-west-1',
        kmsKeyId: null,
        status: 'InSync',
        statusMessage: 'ok',
        lastAccessedDate: null,
      },
    ]);
    expect(detail.versionStages).toEqual({ v1: ['AWSCURRENT'] });
  });
});

describe('diffTags', () => {
  it('should keep reserved aws: tags and diff only the user tags', () => {
    // Act
    const diff = diffTags(
      { 'aws:secretsmanager:owningService': 'rds', team: 'a', old: 'x' },
      { team: 'b', added: 'y' },
    );

    // Assert
    expect(diff).toEqual({ removedKeys: ['old'], changedTags: { team: 'b', added: 'y' } });
  });
});

describe('createSecretsManagerService', () => {
  it('should list every page of secrets', async () => {
    // Arrange
    smMock
      .on(ListSecretsCommand)
      .resolvesOnce({ SecretList: [{ Name: 'a' }], NextToken: 'next' })
      .resolvesOnce({ SecretList: [{ Name: 'b' }] });

    // Act
    const secrets = await service.listSecrets(true);

    // Assert
    expect(secrets.map((secret) => secret.name)).toEqual(['a', 'b']);
    expect(smMock.commandCalls(ListSecretsCommand)[0]?.args[0].input).toMatchObject({
      IncludePlannedDeletion: true,
    });
  });

  it('should create a secret without the default key, empty tags or empty replicas', async () => {
    // Arrange
    smMock.on(CreateSecretCommand).resolves({ ARN, Name: 'app/db', VersionId: 'v1' });

    // Act
    const created = await service.createSecret({
      name: 'app/db',
      secretString: '{"a":"b"}',
      description: '',
      tags: {},
      replicaRegions: [],
    });

    // Assert
    expect(created).toEqual({ arn: ARN, name: 'app/db', versionId: 'v1' });
    expect(smMock.commandCalls(CreateSecretCommand)[0]?.args[0].input).toEqual({
      Name: 'app/db',
      SecretString: '{"a":"b"}',
    });
  });

  it('should send the key, tags and replica Regions when given', async () => {
    // Arrange
    smMock.on(CreateSecretCommand).resolves({ ARN, Name: 'app/db' });

    // Act
    await service.createSecret({
      name: 'app/db',
      secretString: 'x',
      description: 'd',
      kmsKeyId: 'arn:aws:kms:us-east-1:000000000000:key/k',
      tags: { team: 'lc' },
      replicaRegions: [{ region: 'eu-west-1' }, { region: 'eu-central-1', kmsKeyId: 'alias/x' }],
    });

    // Assert
    expect(smMock.commandCalls(CreateSecretCommand)[0]?.args[0].input).toEqual({
      Name: 'app/db',
      SecretString: 'x',
      Description: 'd',
      KmsKeyId: 'arn:aws:kms:us-east-1:000000000000:key/k',
      Tags: [{ Key: 'team', Value: 'lc' }],
      AddReplicaRegions: [{ Region: 'eu-west-1' }, { Region: 'eu-central-1', KmsKeyId: 'alias/x' }],
    });
  });

  it('should send an empty description to clear it', async () => {
    // Arrange
    smMock.on(UpdateSecretCommand).resolves({});

    // Act
    await service.updateSecret('app/db', { description: '' });

    // Assert
    expect(smMock.commandCalls(UpdateSecretCommand)[0]?.args[0].input).toEqual({
      SecretId: 'app/db',
      Description: '',
    });
  });

  it('should schedule deletion with a recovery window or force it', async () => {
    // Arrange
    smMock.on(DeleteSecretCommand).resolves({ DeletionDate: new Date('2026-12-21T08:00:00.000Z') });

    // Act
    const scheduled = await service.deleteSecret('app/db', {
      force: false,
      recoveryWindowInDays: 30,
    });
    await service.deleteSecret('app/db', { force: true });

    // Assert
    expect(scheduled).toEqual({ deletionDate: '2026-12-21T08:00:00.000Z' });
    const inputs = smMock.commandCalls(DeleteSecretCommand).map((call) => call.args[0].input);
    expect(inputs).toEqual([
      { SecretId: 'app/db', RecoveryWindowInDays: 30 },
      { SecretId: 'app/db', ForceDeleteWithoutRecovery: true },
    ]);
  });

  it('should report a binary secret without its bytes', async () => {
    // Arrange
    smMock
      .on(GetSecretValueCommand)
      .resolves({ VersionId: 'v1', SecretBinary: new Uint8Array([1]) });

    // Act
    const value = await service.getSecretValue('app/db');

    // Assert
    expect(value).toEqual({
      versionId: 'v1',
      versionStages: [],
      secretString: null,
      isBinary: true,
      createdDate: null,
    });
  });

  it('should list deprecated versions too', async () => {
    // Arrange
    smMock.on(ListSecretVersionIdsCommand).resolves({
      Versions: [{ VersionId: 'v1' }, { VersionId: 'v2', VersionStages: ['AWSCURRENT'] }],
    });

    // Act
    const versions = await service.listVersions('app/db');

    // Assert
    expect(versions.map((version) => version.stages)).toEqual([[], ['AWSCURRENT']]);
    expect(smMock.commandCalls(ListSecretVersionIdsCommand)[0]?.args[0].input).toMatchObject({
      IncludeDeprecated: true,
    });
  });

  it('should answer a syntax error as a failed validation', async () => {
    // Arrange
    smMock.on(ValidateResourcePolicyCommand).rejects(
      new MalformedPolicyDocumentException({
        message: 'This resource policy contains a syntax error.',
        $metadata: {},
      }),
    );

    // Act
    const validation = await service.validatePolicy('{');

    // Assert
    expect(validation).toEqual({
      valid: false,
      errors: [{ check: 'SyntaxCheck', message: 'This resource policy contains a syntax error.' }],
    });
  });

  it('should map validation errors from the emulator', async () => {
    // Arrange
    smMock.on(ValidateResourcePolicyCommand).resolves({
      PolicyValidationPassed: false,
      ValidationErrors: [{ CheckName: 'BlockPublicPolicyCheck', ErrorMessage: 'public' }],
    });

    // Act
    const validation = await service.validatePolicy('{}', 'app/db');

    // Assert
    expect(validation).toEqual({
      valid: false,
      errors: [{ check: 'BlockPublicPolicyCheck', message: 'public' }],
    });
    expect(smMock.commandCalls(ValidateResourcePolicyCommand)[0]?.args[0].input).toEqual({
      ResourcePolicy: '{}',
      SecretId: 'app/db',
    });
  });

  it('should configure rotation with only the given rules', async () => {
    // Arrange
    smMock.on(RotateSecretCommand).resolves({});

    // Act
    await service.configureRotation('app/db', {
      lambdaArn: 'arn:aws:lambda:us-east-1:000000000000:function:rotate',
      rules: { scheduleExpression: 'rate(4 hours)', duration: '2h' },
      rotateImmediately: false,
    });

    // Assert
    expect(smMock.commandCalls(RotateSecretCommand)[0]?.args[0].input).toEqual({
      SecretId: 'app/db',
      RotationLambdaARN: 'arn:aws:lambda:us-east-1:000000000000:function:rotate',
      RotationRules: { ScheduleExpression: 'rate(4 hours)', Duration: '2h' },
      RotateImmediately: false,
    });
  });

  it('should untag removed keys and tag changed ones, leaving aws: tags alone', async () => {
    // Arrange
    smMock.on(DescribeSecretCommand).resolves({
      Tags: [
        { Key: 'aws:secretsmanager:owningService', Value: 'rds' },
        { Key: 'old', Value: '1' },
        { Key: 'same', Value: 's' },
      ],
    });
    smMock.on(UntagResourceCommand).resolves({});
    smMock.on(TagResourceCommand).resolves({});

    // Act
    await service.setTags('app/db', { same: 's', added: '2' });

    // Assert
    expect(smMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
      SecretId: 'app/db',
      TagKeys: ['old'],
    });
    expect(smMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
      SecretId: 'app/db',
      Tags: [{ Key: 'added', Value: '2' }],
    });
  });

  it('should send no tag calls when nothing changed', async () => {
    // Arrange
    smMock.on(DescribeSecretCommand).resolves({ Tags: [{ Key: 'same', Value: 's' }] });

    // Act
    await service.setTags('app/db', { same: 's' });

    // Assert
    expect(smMock.commandCalls(UntagResourceCommand)).toHaveLength(0);
    expect(smMock.commandCalls(TagResourceCommand)).toHaveLength(0);
  });
});
