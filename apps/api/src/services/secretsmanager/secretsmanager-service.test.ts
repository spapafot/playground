import {
  CreateSecretCommand,
  DeleteSecretCommand,
  DescribeSecretCommand,
  GetResourcePolicyCommand,
  GetSecretValueCommand,
  ListSecretVersionIdsCommand,
  ListSecretsCommand,
  MalformedPolicyDocumentException,
  PutResourcePolicyCommand,
  PutSecretValueCommand,
  RotateSecretCommand,
  SecretsManagerClient,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateSecretCommand,
  UpdateSecretVersionStageCommand,
  ValidateResourcePolicyCommand,
} from '@aws-sdk/client-secrets-manager';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createSecretsManagerService,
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
    await service.setTags('app/db', { tags: { same: 's', added: '2' } });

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
    await service.setTags('app/db', { tags: { same: 's' } });

    // Assert
    expect(smMock.commandCalls(UntagResourceCommand)).toHaveLength(0);
    expect(smMock.commandCalls(TagResourceCommand)).toHaveLength(0);
  });

  it('should give removed tags back when the changed ones are refused', async () => {
    // Arrange
    smMock.on(DescribeSecretCommand).resolves({ Tags: [{ Key: 'old', Value: '1' }] });
    smMock.on(UntagResourceCommand).resolves({});
    smMock.on(TagResourceCommand).rejectsOnce(new Error('Refused.')).resolves({});

    // Act
    const save = service.setTags('app/db', { tags: { added: '2' }, loaded: { old: '1' } });

    // Assert
    await expect(save).rejects.toThrow('Refused.');
    expect(smMock.commandCalls(TagResourceCommand)[1]?.args[0].input.Tags).toEqual([
      { Key: 'old', Value: '1' },
    ]);
  });

  describe('the rotation strategy', () => {
    const DATABASE = { username: 'app', password: 'secret', engine: 'mysql', port: 3306 };
    const ADMIN_ARN = 'arn:aws:secretsmanager:us-east-1:000000000000:secret:admin-AbCdEf';
    const STAGES = { v1: ['AWSPREVIOUS'], v2: ['AWSCURRENT'] };

    function currentValue(value: string | object, stages: Record<string, string[]> = STAGES): void {
      const SecretString = typeof value === 'string' ? value : JSON.stringify(value);
      smMock.on(DescribeSecretCommand).resolves({ VersionIdsToStages: stages });
      smMock.on(GetSecretValueCommand).resolves({ SecretString, VersionId: 'v2' });
      smMock.on(PutSecretValueCommand).resolves({ VersionId: 'v3' });
      smMock.on(RotateSecretCommand).resolves({});
      smMock.on(UpdateSecretVersionStageCommand).resolves({});
    }

    function setStrategy(adminSecretArn: string | null, versionId = 'v2'): Promise<void> {
      return service.configureRotation('app/db', {
        rotateImmediately: true,
        strategy: { adminSecretArn, loaded: { versionId } },
      });
    }

    it.each([
      ['a single user', DATABASE, { adminSecretArn: null, versionId: 'v2' }],
      [
        'alternating users',
        { ...DATABASE, masterarn: ADMIN_ARN },
        { adminSecretArn: ADMIN_ARN, versionId: 'v2' },
      ],
      ['no database', { apiKey: 'secret' }, null],
      ['plain text', 'secret', null],
    ])('should answer the strategy of %s without the value', async (_kind, value, strategy) => {
      // Arrange
      currentValue(value);

      // Act
      const settings = await service.getRotationSettings('app/db');

      // Assert
      expect(settings).toMatchObject({ enabled: false, strategy, strategyError: null });
      expect(JSON.stringify(settings)).not.toContain('secret"');
    });

    it('should answer the other settings when the value cannot be read', async () => {
      // Arrange
      currentValue(DATABASE);
      smMock.on(GetSecretValueCommand).rejects(new Error('The key is disabled.'));

      // Act
      const settings = await service.getRotationSettings('app/db');

      // Assert
      expect(settings).toMatchObject({ strategy: null, strategyError: 'The key is disabled.' });
    });

    it('should not read the value of a secret that has none', async () => {
      // Arrange
      currentValue(DATABASE, {});

      // Act
      const settings = await service.getRotationSettings('app/db');

      // Assert
      expect(settings).toMatchObject({ strategy: null, strategyError: null });
      expect(smMock.commandCalls(GetSecretValueCommand)).toHaveLength(0);
    });

    it('should store the secret that performs the rotation in the value before it rotates', async () => {
      // Arrange
      currentValue(DATABASE);

      // Act
      await setStrategy(ADMIN_ARN);

      // Assert
      const [put] = smMock.commandCalls(PutSecretValueCommand);
      const [rotate] = smMock.commandCalls(RotateSecretCommand);
      expect(JSON.parse(put?.args[0].input.SecretString ?? '')).toEqual({
        ...DATABASE,
        masterarn: ADMIN_ARN,
      });
      expect(put?.calledBefore(rotate!)).toBe(true);
    });

    it('should take the key out of the value for a single user', async () => {
      // Arrange
      currentValue({ ...DATABASE, masterarn: ADMIN_ARN });

      // Act
      await setStrategy(null);

      // Assert
      const [put] = smMock.commandCalls(PutSecretValueCommand);
      expect(JSON.parse(put?.args[0].input.SecretString ?? '')).toEqual(DATABASE);
    });

    it('should keep every number of the value as it is written', async () => {
      // Arrange
      currentValue(
        '{"engine": "mysql", "accountNumber": 12345678901234567890, "port": 3306.0, "weights": [1.50, 1e5, -0, 1e400]}',
      );

      // Act
      await setStrategy(ADMIN_ARN);

      // Assert
      const [put] = smMock.commandCalls(PutSecretValueCommand);
      expect(put?.args[0].input.SecretString).toBe(
        `{"engine":"mysql","accountNumber":12345678901234567890,"port":3306.0,"weights":[1.50,1e5,-0,1e400],"masterarn":"${ADMIN_ARN}"}`,
      );
    });

    it('should make no new version when the value already has the strategy', async () => {
      // Arrange
      currentValue(DATABASE);

      // Act
      await setStrategy(null);

      // Assert
      expect(smMock.commandCalls(PutSecretValueCommand)).toHaveLength(0);
      expect(smMock.commandCalls(RotateSecretCommand)).toHaveLength(1);
    });

    it('should refuse the strategy when the value changed since the form was opened', async () => {
      // Arrange
      currentValue(DATABASE);

      // Act
      const save = setStrategy(ADMIN_ARN, 'v1');

      // Assert
      await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
      expect(smMock.commandCalls(PutSecretValueCommand)).toHaveLength(0);
      expect(smMock.commandCalls(RotateSecretCommand)).toHaveLength(0);
    });

    it('should refuse the strategy for a value that is not one of a database', async () => {
      // Arrange
      currentValue({ apiKey: 'secret' });

      // Act
      const save = setStrategy(ADMIN_ARN);

      // Assert
      await expect(save).rejects.toMatchObject({ $metadata: { httpStatusCode: 400 } });
      expect(smMock.commandCalls(RotateSecretCommand)).toHaveLength(0);
    });

    it.each([
      ['the version before it', STAGES, 'v1'],
      ['no version', { v2: ['AWSCURRENT'] }, undefined],
    ])(
      'should put the labels back when the rotation is refused, with AWSPREVIOUS on %s',
      async (_kind, stages, previousVersionId) => {
        // Arrange
        currentValue(DATABASE, stages);
        smMock.on(RotateSecretCommand).rejects(new Error('Cannot invoke the function.'));

        // Act
        const save = setStrategy(ADMIN_ARN);

        // Assert
        await expect(save).rejects.toThrow(/^Cannot invoke the function\.$/);
        const moves = smMock.commandCalls(UpdateSecretVersionStageCommand);
        expect(moves.map((move) => move.args[0].input)).toEqual([
          {
            SecretId: 'app/db',
            VersionStage: 'AWSCURRENT',
            MoveToVersionId: 'v2',
            RemoveFromVersionId: 'v3',
          },
          {
            SecretId: 'app/db',
            VersionStage: 'AWSPREVIOUS',
            MoveToVersionId: previousVersionId,
            RemoveFromVersionId: 'v3',
          },
        ]);
      },
    );

    it('should say that the new value stays when the labels cannot be put back', async () => {
      // Arrange
      currentValue(DATABASE);
      smMock.on(RotateSecretCommand).rejects(new Error('Cannot invoke the function.'));
      smMock.on(UpdateSecretVersionStageCommand).rejects(new Error('No'));

      // Act
      const save = setStrategy(ADMIN_ARN);

      // Assert
      await expect(save).rejects.toThrow(
        'Cannot invoke the function. The new rotation strategy stays in the value of the secret.',
      );
    });
  });

  describe('with the state that the form was opened with', () => {
    const CHANGED = { name: 'ChangedSinceOpened' };

    it('should store a value only while the version it was made from is current', async () => {
      // Arrange
      smMock.on(PutSecretValueCommand).resolves({});
      smMock.on(DescribeSecretCommand).resolves({
        VersionIdsToStages: { v1: ['AWSPREVIOUS'], v2: ['AWSCURRENT'], v3: ['AWSPENDING'] },
      });

      // Act
      const outdated = service.putSecretValue('app/db', {
        secretString: 'typed',
        loaded: { versionId: 'v1' },
      });

      // Assert
      await expect(outdated).rejects.toMatchObject(CHANGED);
      expect(smMock.commandCalls(PutSecretValueCommand)).toHaveLength(0);

      // Act
      await service.putSecretValue('app/db', {
        secretString: 'typed',
        loaded: { versionId: 'v2' },
      });

      // Assert
      expect(smMock.commandCalls(PutSecretValueCommand)).toHaveLength(1);
    });

    it('should replace only the policy that the editor was opened with', async () => {
      // Arrange
      smMock.on(PutResourcePolicyCommand).resolves({});
      smMock.on(GetResourcePolicyCommand).resolves({ ResourcePolicy: '{"Statement": [1]}' });

      // Act
      const outdated = service.putPolicy('app/db', { policy: '{"Statement":[2]}', loaded: null });

      // Assert
      await expect(outdated).rejects.toMatchObject(CHANGED);
      expect(smMock.commandCalls(PutResourcePolicyCommand)).toHaveLength(0);

      // Act
      await service.putPolicy('app/db', {
        policy: '{"Statement":[2]}',
        loaded: '{"Statement":[1]}',
      });

      // Assert
      expect(smMock.commandCalls(PutResourcePolicyCommand)).toHaveLength(1);
    });

    it('should set a new function without comparing or sending the rules', async () => {
      // Arrange
      const lambdaArn = 'arn:aws:lambda:us-east-1:000000000000:function:other';
      smMock.on(RotateSecretCommand).resolves({});
      smMock.on(DescribeSecretCommand).resolves({
        RotationEnabled: true,
        RotationRules: { ScheduleExpression: 'rate(5 days)' },
      });

      // Act
      await service.configureRotation('app/db', {
        lambdaArn,
        rotateImmediately: false,
        loaded: {
          enabled: true,
          automaticallyAfterDays: 30,
          scheduleExpression: null,
          duration: null,
        },
      });

      // Assert
      expect(smMock.commandCalls(RotateSecretCommand)[0]?.args[0].input).toEqual({
        SecretId: 'app/db',
        RotationLambdaARN: lambdaArn,
        RotateImmediately: false,
      });
    });

    it('should refuse a new function when somebody set another one', async () => {
      // Arrange
      smMock.on(DescribeSecretCommand).resolves({
        RotationEnabled: true,
        RotationLambdaARN: 'arn:aws:lambda:us-east-1:000000000000:function:elsewhere',
      });

      // Act
      const save = service.configureRotation('app/db', {
        lambdaArn: 'arn:aws:lambda:us-east-1:000000000000:function:mine',
        rotateImmediately: false,
        loaded: {
          enabled: true,
          lambdaArn: 'arn:aws:lambda:us-east-1:000000000000:function:first',
          automaticallyAfterDays: null,
          scheduleExpression: null,
          duration: null,
        },
      });

      // Assert
      await expect(save).rejects.toMatchObject(CHANGED);
      expect(smMock.commandCalls(RotateSecretCommand)).toHaveLength(0);
    });

    it.each([
      [
        'the window',
        { RotationEnabled: true, RotationRules: { AutomaticallyAfterDays: 30, Duration: '5h' } },
      ],
      ['the schedule', { RotationEnabled: true, RotationRules: { AutomaticallyAfterDays: 7 } }],
      ['the switch', { RotationEnabled: false, RotationRules: { AutomaticallyAfterDays: 30 } }],
    ])('should refuse new rotation rules when %s changed elsewhere', async (_part, secret) => {
      // Arrange
      smMock.on(DescribeSecretCommand).resolves(secret);

      // Act
      const save = service.configureRotation('app/db', {
        rules: { automaticallyAfterDays: 60 },
        rotateImmediately: false,
        loaded: {
          enabled: true,
          automaticallyAfterDays: 30,
          scheduleExpression: null,
          duration: null,
        },
      });

      // Assert
      await expect(save).rejects.toMatchObject(CHANGED);
      expect(smMock.commandCalls(RotateSecretCommand)).toHaveLength(0);
    });
  });
});
