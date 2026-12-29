import {
  AddTagsToResourceCommand,
  DeleteParametersCommand,
  DescribeParametersCommand,
  GetParameterCommand,
  GetParameterHistoryCommand,
  LabelParameterVersionCommand,
  ListTagsForResourceCommand,
  type ParameterMetadata,
  PutParameterCommand,
  RemoveTagsFromResourceCommand,
  SSMClient,
  UnlabelParameterVersionCommand,
} from '@aws-sdk/client-ssm';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSsmService } from './ssm-service.js';

const NAME = '/app/prod/url';
const ARN = `arn:aws:ssm:us-east-1:000000000000:parameter${NAME}`;
const PLAIN_SECRET = 'plain-secret';
/** The state of metadata() without a change. */
const LOADED = { version: 3, lastModifiedDate: '2026-01-02T10:00:00.000Z' };

const ssmMock = mockClient(SSMClient);
const wait = vi.fn(async () => undefined);
const service = createSsmService({
  getClient: () => new SSMClient({ region: 'us-east-1' }),
  wait,
});

function metadata(overrides: ParameterMetadata = {}): ParameterMetadata {
  return {
    Name: NAME,
    ARN,
    Type: 'String',
    Tier: 'Standard',
    DataType: 'text',
    Version: 3,
    LastModifiedDate: new Date('2026-01-02T10:00:00.000Z'),
    LastModifiedUser: 'arn:aws:iam::000000000000:user/emulator',
    ...overrides,
  };
}

function awsError(name: string, message = 'UnknownError'): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: 400 } });
}

beforeEach(() => {
  ssmMock.reset();
  wait.mockClear();
});

describe('listParameters', () => {
  it('should follow every page and leave out the public parameters', async () => {
    // Arrange
    ssmMock
      .on(DescribeParametersCommand)
      .resolvesOnce({ Parameters: [metadata()], NextToken: 'next' })
      .resolvesOnce({
        Parameters: [metadata({ Name: '/aws/service/ecs/ami' }), metadata({ Name: 'key.one' })],
      });

    // Act
    const parameters = await service.listParameters([]);

    // Assert
    expect(parameters.map((parameter) => parameter.name)).toEqual([NAME, 'key.one']);
    // The paginator writes the token into the input that the first call used too
    const calls = ssmMock.commandCalls(DescribeParametersCommand);
    expect(calls).toHaveLength(2);
    expect(calls[1]?.args[0].input).toEqual({ MaxResults: 50, NextToken: 'next' });
  });

  it('should answer no date for the 1970 of the emulator', async () => {
    // Arrange
    ssmMock.on(DescribeParametersCommand).resolves({
      Parameters: [metadata({ LastModifiedDate: new Date(0) })],
    });

    // Act
    const parameters = await service.listParameters([]);

    // Assert
    expect(parameters[0]?.lastModifiedDate).toBeNull();
  });

  it('should send the filters in the format of AWS', async () => {
    // Arrange
    ssmMock.on(DescribeParametersCommand).resolves({ Parameters: [] });

    // Act
    await service.listParameters([
      { key: 'Name', option: 'Contains', values: ['prod'] },
      { key: 'tag:team' },
    ]);

    // Assert
    const [call] = ssmMock.commandCalls(DescribeParametersCommand);
    expect(call?.args[0].input.ParameterFilters).toEqual([
      { Key: 'Name', Option: 'Contains', Values: ['prod'] },
      { Key: 'tag:team', Option: undefined, Values: undefined },
    ]);
  });
});

describe('getParameter', () => {
  it('should answer the value of the described version', async () => {
    // Arrange
    ssmMock.on(DescribeParametersCommand).resolves({ Parameters: [metadata()] });
    ssmMock.on(GetParameterCommand).resolves({ Parameter: { Value: 'https://a', Version: 3 } });

    // Act
    const parameter = await service.getParameter(NAME);

    // Assert
    expect(parameter.value).toBe('https://a');
    expect(parameter.lastModifiedDate).toBe('2026-01-02T10:00:00.000Z');
    const [call] = ssmMock.commandCalls(GetParameterCommand);
    expect(call?.args[0].input).toEqual({ Name: `${NAME}:3`, WithDecryption: false });
  });

  it('should not read the value of a SecureString', async () => {
    // Arrange
    ssmMock
      .on(DescribeParametersCommand)
      .resolves({ Parameters: [metadata({ Type: 'SecureString', KeyId: 'alias/aws/ssm' })] });

    // Act
    const parameter = await service.getParameter(NAME);

    // Assert
    expect(parameter.value).toBeNull();
    expect(parameter.keyId).toBe('alias/aws/ssm');
    expect(ssmMock.commandCalls(GetParameterCommand)).toHaveLength(0);
  });

  it('should name the parameter that does not exist', async () => {
    // Arrange
    ssmMock.on(DescribeParametersCommand).resolves({ Parameters: [] });

    // Act and Assert
    await expect(service.getParameter(NAME)).rejects.toMatchObject({
      name: 'ParameterNotFound',
      message: `The parameter ${NAME} does not exist.`,
      $metadata: { httpStatusCode: 404 },
    });
  });
});

describe('getDecryptedValue', () => {
  it('should ask for the plain text', async () => {
    // Arrange
    ssmMock.on(GetParameterCommand).resolves({ Parameter: { Value: PLAIN_SECRET, Version: 2 } });

    // Act
    const value = await service.getDecryptedValue(NAME);

    // Assert
    expect(value).toEqual({ value: PLAIN_SECRET, version: 2 });
    const [call] = ssmMock.commandCalls(GetParameterCommand);
    expect(call?.args[0].input).toEqual({ Name: NAME, WithDecryption: true });
  });

  it('should replace the "UnknownError" of a missing parameter', async () => {
    // Arrange
    ssmMock.on(GetParameterCommand).rejects(awsError('ParameterNotFound'));

    // Act and Assert
    await expect(service.getDecryptedValue(NAME)).rejects.toThrow('does not exist');
  });
});

describe('getHistory', () => {
  it('should answer the newest version first and no values', async () => {
    // Arrange
    ssmMock.on(GetParameterHistoryCommand).resolves({
      Parameters: [
        { Version: 1, Type: 'SecureString', Value: 'cipher-1', Labels: ['old'], Tier: 'Standard' },
        { Version: 2, Type: 'SecureString', Value: 'cipher-2', Tier: 'Standard' },
      ],
    });

    // Act
    const versions = await service.getHistory(NAME);

    // Assert
    expect(versions.map((version) => version.version)).toEqual([2, 1]);
    expect(versions[1]?.labels).toEqual(['old']);
    expect(JSON.stringify(versions)).not.toContain('cipher');
  });

  it('should follow every page', async () => {
    // Arrange
    ssmMock
      .on(GetParameterHistoryCommand)
      .resolvesOnce({ Parameters: [{ Version: 1 }], NextToken: 'next' })
      .resolvesOnce({ Parameters: [{ Version: 2 }] });

    // Act
    const versions = await service.getHistory(NAME);

    // Assert
    expect(versions.map((version) => version.version)).toEqual([2, 1]);
  });
});

describe('createParameter', () => {
  it('should send only the given settings', async () => {
    // Arrange
    ssmMock.on(PutParameterCommand).resolves({ Version: 1, Tier: 'Advanced' });

    // Act
    const saved = await service.createParameter({
      name: NAME,
      type: 'String',
      value: 'v',
      tier: 'Advanced',
      policies: [{ Type: 'NoChangeNotification', Version: '1.0' }],
      tags: { team: 'web' },
    });

    // Assert
    expect(saved).toEqual({ name: NAME, version: 1, tier: 'Advanced' });
    const [call] = ssmMock.commandCalls(PutParameterCommand);
    expect(call?.args[0].input).toEqual({
      Name: NAME,
      Type: 'String',
      Value: 'v',
      Tier: 'Advanced',
      Policies: '[{"Type":"NoChangeNotification","Version":"1.0"}]',
      Tags: [{ Key: 'team', Value: 'web' }],
      Description: undefined,
      DataType: undefined,
      KeyId: undefined,
      AllowedPattern: undefined,
    });
    expect(ssmMock.commandCalls(DescribeParametersCommand)).toHaveLength(0);
  });

  it('should answer the stored name of a single level', async () => {
    // Arrange
    ssmMock.on(PutParameterCommand).resolves({ Version: 1 });

    // Act
    const saved = await service.createParameter({ name: '/key', type: 'String', value: 'v' });

    // Assert
    expect(saved.name).toBe('key');
  });

  it('should wait until an image parameter is there', async () => {
    // Arrange
    ssmMock.on(PutParameterCommand).resolves({ Version: 1 });
    ssmMock
      .on(DescribeParametersCommand)
      .resolvesOnce({ Parameters: [] })
      .resolves({ Parameters: [metadata({ Version: 1 })] });

    // Act
    const saved = await service.createParameter({
      name: NAME,
      type: 'String',
      value: 'ami-1',
      dataType: 'aws:ec2:image',
    });

    // Assert
    expect(saved.version).toBe(1);
    expect(wait).toHaveBeenCalledTimes(1);
  });

  it('should say so when an image parameter never appears', async () => {
    // Arrange
    ssmMock.on(PutParameterCommand).resolves({ Version: 1 });
    ssmMock.on(DescribeParametersCommand).resolves({ Parameters: [] });

    // Act and Assert
    await expect(
      service.createParameter({
        name: NAME,
        type: 'String',
        value: 'ami-unknown',
        dataType: 'aws:ec2:image',
      }),
    ).rejects.toMatchObject({ name: 'ImageNotAvailable' });
  });
});

describe('updateParameter', () => {
  it('should refuse a save from an older version', async () => {
    // Arrange
    ssmMock.on(DescribeParametersCommand).resolves({ Parameters: [metadata({ Version: 4 })] });

    // Act and Assert
    await expect(
      service.updateParameter(NAME, { value: 'new', loaded: LOADED }),
    ).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(ssmMock.commandCalls(PutParameterCommand)).toHaveLength(0);
  });

  it('should refuse a save when the parameter was deleted and created again', async () => {
    // Arrange
    const LastModifiedDate = new Date('2026-01-02T11:00:00.000Z');
    ssmMock
      .on(DescribeParametersCommand)
      .resolves({ Parameters: [metadata({ LastModifiedDate })] });

    // Act and Assert
    await expect(
      service.updateParameter(NAME, { value: 'new', loaded: LOADED }),
    ).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(ssmMock.commandCalls(PutParameterCommand)).toHaveLength(0);
  });

  it('should name the version that another client saved during the save', async () => {
    // Arrange
    ssmMock.on(DescribeParametersCommand).resolves({ Parameters: [metadata()] });
    ssmMock.on(PutParameterCommand).resolves({ Version: 5, Tier: 'Standard' });

    // Act
    const saved = await service.updateParameter(NAME, { value: 'new', loaded: LOADED });

    // Assert
    expect(saved).toMatchObject({ version: 5, replacedVersion: 4 });
  });

  it('should keep the value when only a setting changes', async () => {
    // Arrange
    ssmMock
      .on(DescribeParametersCommand)
      .resolves({ Parameters: [metadata({ Type: 'SecureString' })] });
    ssmMock.on(GetParameterCommand).resolves({ Parameter: { Value: PLAIN_SECRET, Version: 3 } });
    ssmMock.on(PutParameterCommand).resolves({ Version: 4, Tier: 'Standard' });

    // Act
    const saved = await service.updateParameter(NAME, { description: 'x', loaded: LOADED });

    // Assert
    expect(saved).toEqual({ name: NAME, version: 4, tier: 'Standard', replacedVersion: null });
    const [read] = ssmMock.commandCalls(GetParameterCommand);
    expect(read?.args[0].input).toEqual({ Name: `${NAME}:3`, WithDecryption: true });
    const [put] = ssmMock.commandCalls(PutParameterCommand);
    expect(put?.args[0].input).toMatchObject({
      Name: NAME,
      Value: PLAIN_SECRET,
      Overwrite: true,
      Description: 'x',
    });
    expect(put?.args[0].input.Type).toBeUndefined();
  });

  it('should send an empty list to take every policy away', async () => {
    // Arrange
    ssmMock.on(DescribeParametersCommand).resolves({ Parameters: [metadata()] });
    ssmMock.on(PutParameterCommand).resolves({ Version: 4 });

    // Act
    await service.updateParameter(NAME, { value: 'v', policies: [] });

    // Assert
    expect(ssmMock.commandCalls(PutParameterCommand)[0]?.args[0].input.Policies).toBe('[]');
  });

  it('should say so when a new version of an image parameter is not stored', async () => {
    // Arrange
    ssmMock
      .on(DescribeParametersCommand)
      .resolves({ Parameters: [metadata({ DataType: 'aws:ec2:image', Version: 3 })] });
    ssmMock.on(PutParameterCommand).resolves({ Version: 4 });

    // Act and Assert
    await expect(service.updateParameter(NAME, { value: 'ami-unknown' })).rejects.toMatchObject({
      name: 'ImageNotAvailable',
    });
  });
});

describe('deleteParameters', () => {
  it('should delete ten names a call and report the missing ones', async () => {
    // Arrange
    const names = Array.from({ length: 12 }, (_unused, index) => `/app/p${index}`);
    ssmMock
      .on(DeleteParametersCommand)
      .resolvesOnce({ DeletedParameters: names.slice(0, 10) })
      .resolvesOnce({ DeletedParameters: ['/app/p10'], InvalidParameters: ['/app/p11'] });

    // Act
    const result = await service.deleteParameters(names);

    // Assert
    expect(result.deletedNames).toHaveLength(11);
    expect(result.missingNames).toEqual(['/app/p11']);
    expect(result.failure).toBeNull();
    expect(ssmMock.commandCalls(DeleteParametersCommand)).toHaveLength(2);
  });

  it('should say what is left when a later call fails', async () => {
    // Arrange
    const names = Array.from({ length: 12 }, (_unused, index) => `/app/p${index}`);
    ssmMock
      .on(DeleteParametersCommand)
      .resolvesOnce({ DeletedParameters: names.slice(0, 10) })
      .rejects(awsError('ThrottlingException', 'Slow down.'));

    // Act
    const result = await service.deleteParameters(names);

    // Assert
    expect(result.deletedNames).toHaveLength(10);
    expect(result.failure).toEqual({ names: ['/app/p10', '/app/p11'], message: 'Slow down.' });
  });

  it('should fail as a whole when nothing was deleted', async () => {
    // Arrange
    ssmMock.on(DeleteParametersCommand).rejects(awsError('ThrottlingException', 'Slow down.'));

    // Act and Assert
    await expect(service.deleteParameters([NAME])).rejects.toThrow('Slow down.');
  });
});

describe('setLabels', () => {
  it('should send only the labels that changed', async () => {
    // Arrange
    ssmMock.on(UnlabelParameterVersionCommand).resolves({ RemovedLabels: ['old'] });
    ssmMock.on(LabelParameterVersionCommand).resolves({ InvalidLabels: [] });

    // Act
    await service.setLabels(NAME, 2, { labels: ['kept', 'new'], loaded: ['kept', 'old'] });

    // Assert
    expect(ssmMock.commandCalls(UnlabelParameterVersionCommand)[0]?.args[0].input).toEqual({
      Name: NAME,
      ParameterVersion: 2,
      Labels: ['old'],
    });
    expect(ssmMock.commandCalls(LabelParameterVersionCommand)[0]?.args[0].input.Labels).toEqual([
      'new',
    ]);
  });

  it('should attach the removed labels again when the new ones are refused', async () => {
    // Arrange
    ssmMock.on(UnlabelParameterVersionCommand).resolves({ RemovedLabels: ['old'] });
    ssmMock
      .on(LabelParameterVersionCommand)
      .resolvesOnce({ InvalidLabels: ['new'] })
      .resolves({ InvalidLabels: [] });

    // Act and Assert
    await expect(
      service.setLabels(NAME, 2, { labels: ['new'], loaded: ['old'] }),
    ).rejects.toMatchObject({ name: 'InvalidLabels' });
    const calls = ssmMock.commandCalls(LabelParameterVersionCommand);
    expect(calls.map((call) => call.args[0].input.Labels)).toEqual([['new'], ['old']]);
  });
});

describe('tags', () => {
  it('should save only the changed tags', async () => {
    // Arrange
    ssmMock.on(ListTagsForResourceCommand).resolves({
      TagList: [
        { Key: 'team', Value: 'web' },
        { Key: 'old', Value: '1' },
      ],
    });
    ssmMock.on(RemoveTagsFromResourceCommand).resolves({});
    ssmMock.on(AddTagsToResourceCommand).resolves({});

    // Act
    await service.setTags(NAME, {
      tags: { team: 'web', stage: 'prod' },
      loaded: { team: 'web', old: '1' },
    });

    // Assert
    expect(ssmMock.commandCalls(RemoveTagsFromResourceCommand)[0]?.args[0].input).toEqual({
      ResourceType: 'Parameter',
      ResourceId: NAME,
      TagKeys: ['old'],
    });
    expect(ssmMock.commandCalls(AddTagsToResourceCommand)[0]?.args[0].input.Tags).toEqual([
      { Key: 'stage', Value: 'prod' },
    ]);
  });

  it('should answer 404 for the tags of a missing parameter', async () => {
    // Arrange
    ssmMock.on(ListTagsForResourceCommand).rejects(awsError('InvalidResourceId'));

    // Act and Assert
    await expect(service.getTags(NAME)).rejects.toMatchObject({
      name: 'ParameterNotFound',
      $metadata: { httpStatusCode: 404 },
    });
  });
});
