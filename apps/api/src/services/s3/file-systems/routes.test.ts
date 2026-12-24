import {
  CreateAccessPointCommand,
  CreateFileSystemCommand,
  CreateMountTargetCommand,
  DeleteAccessPointCommand,
  DeleteFileSystemCommand,
  DeleteMountTargetCommand,
  GetAccessPointCommand,
  GetFileSystemCommand,
  GetFileSystemPolicyCommand,
  GetMountTargetCommand,
  GetSynchronizationConfigurationCommand,
  ListAccessPointsCommand,
  ListFileSystemsCommand,
  ListMountTargetsCommand,
  ListTagsForResourceCommand,
  PutSynchronizationConfigurationCommand,
  S3FilesClient,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateMountTargetCommand,
} from '@aws-sdk/client-s3files';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  awsError,
  callRoute,
  createTestAreaContext,
  withApiErrors,
} from '../shared/area-test-context.js';
import { createFileSystemsRoutes } from './routes.js';

const filesMock = mockClient(S3FilesClient);
const FILE_SYSTEM_ID = 'fs-11111111111111111';
const FILE_SYSTEM_PATH = `/file-systems/${FILE_SYSTEM_ID}`;
const MOUNT_TARGET_ID = 'fsmt-11111111111111111';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/files';
const IMPORT_RULE = { prefix: '', trigger: 'ON_FILE_ACCESS', sizeLessThan: 1024 } as const;

function routes() {
  return withApiErrors(createFileSystemsRoutes(createTestAreaContext()));
}

describe('S3 file system routes', () => {
  beforeEach(() => {
    filesMock.reset();
    filesMock.on(GetFileSystemCommand).resolves({
      fileSystemId: FILE_SYSTEM_ID,
      bucket: 'arn:aws:s3:::demo',
      prefix: 'data/',
      status: 'available',
      roleArn: ROLE_ARN,
    });
    filesMock
      .on(GetFileSystemPolicyCommand)
      .rejects(awsError('ResourceNotFoundException', 404))
      .on(GetSynchronizationConfigurationCommand)
      .rejects(awsError('ResourceNotFoundException', 404))
      .on(ListTagsForResourceCommand)
      .resolves({ tags: [{ key: 'Name', value: 'shared' }] });
  });

  it('should list the file systems of one bucket', async () => {
    filesMock.on(ListFileSystemsCommand).resolves({
      fileSystems: [
        {
          fileSystemId: FILE_SYSTEM_ID,
          fileSystemArn: 'arn:fs',
          bucket: 'arn:aws:s3:::demo',
          status: 'available',
          creationTime: new Date('2026-12-01T10:00:00Z'),
          roleArn: ROLE_ARN,
          ownerId: '000000000000',
        },
      ],
    });

    const response = await callRoute(routes(), '/file-systems?bucketName=demo');

    expect(response.body).toEqual({
      fileSystems: [
        {
          id: FILE_SYSTEM_ID,
          arn: 'arn:fs',
          name: null,
          bucketName: 'demo',
          status: 'available',
          statusMessage: null,
          creationDate: '2026-12-01T10:00:00.000Z',
        },
      ],
    });
    expect(filesMock.commandCalls(ListFileSystemsCommand)[0]?.args[0].input.bucket).toBe(
      'arn:aws:s3:::demo',
    );
  });

  it('should describe a file system without a policy or synchronization rules', async () => {
    const response = await callRoute(routes(), FILE_SYSTEM_PATH);

    expect(response).toMatchObject({
      status: 200,
      body: {
        fileSystem: {
          name: 'shared',
          bucketName: 'demo',
          prefix: 'data/',
          policy: null,
          synchronization: null,
          tags: { Name: 'shared' },
        },
      },
    });
  });

  it('should create an access point and mount targets with a new file system', async () => {
    filesMock
      .on(CreateFileSystemCommand)
      .resolves({ fileSystemId: FILE_SYSTEM_ID })
      .on(CreateAccessPointCommand)
      .resolves({ accessPointId: 'fsap-1' })
      .on(CreateMountTargetCommand)
      .resolves({ mountTargetId: 'fsmt-1' });

    const response = await callRoute(routes(), '/file-systems', 'POST', {
      bucketName: 'demo',
      prefix: 'data/',
      roleArn: ROLE_ARN,
      subnetIds: ['subnet-a', 'subnet-b'],
    });

    expect(response).toMatchObject({ status: 201, body: { warnings: [] } });
    expect(filesMock.commandCalls(CreateAccessPointCommand)).toHaveLength(1);
    // The emulator refuses an empty tag list
    expect(filesMock.commandCalls(CreateFileSystemCommand)[0]?.args[0].input.tags).toBeUndefined();
    expect(
      filesMock.commandCalls(CreateMountTargetCommand).map((call) => call.args[0].input.subnetId),
    ).toEqual(['subnet-a', 'subnet-b']);
  });

  it('should report a mount target that failed as a warning', async () => {
    filesMock
      .on(CreateFileSystemCommand)
      .resolves({ fileSystemId: FILE_SYSTEM_ID })
      .on(CreateAccessPointCommand)
      .resolves({ accessPointId: 'fsap-1' })
      .on(CreateMountTargetCommand)
      .rejects(awsError('ResourceNotFoundException', 404, 'No such subnet'));

    const response = await callRoute(routes(), '/file-systems', 'POST', {
      bucketName: 'demo',
      roleArn: ROLE_ARN,
      subnetIds: ['subnet-a'],
    });

    expect(response).toMatchObject({ status: 201, body: { warnings: ['No such subnet'] } });
  });

  it('should refuse a prefix without a closing slash', async () => {
    const response = await callRoute(routes(), '/file-systems', 'POST', {
      bucketName: 'demo',
      prefix: 'data',
      roleArn: ROLE_ARN,
      subnetIds: [],
    });

    expect(response.status).toBe(400);
    expect(filesMock.commandCalls(CreateFileSystemCommand)).toHaveLength(0);
  });

  it('should delete the access points and mount targets before the file system', async () => {
    filesMock
      .on(ListAccessPointsCommand)
      .resolves({
        accessPoints: [
          {
            accessPointId: 'fsap-1',
            accessPointArn: 'arn:ap',
            fileSystemId: FILE_SYSTEM_ID,
            status: 'available',
            ownerId: '000000000000',
          },
        ],
      })
      .on(ListMountTargetsCommand)
      .resolvesOnce({
        mountTargets: [{ mountTargetId: 'fsmt-1', ownerId: '000000000000', subnetId: 'subnet-a' }],
      })
      .resolves({ mountTargets: [] })
      .on(GetMountTargetCommand)
      .resolves({ mountTargetId: 'fsmt-1', ownerId: '000000000000', subnetId: 'subnet-a' });

    const response = await callRoute(routes(), FILE_SYSTEM_PATH, 'DELETE');

    expect(response.status).toBe(204);
    expect(filesMock.commandCalls(DeleteAccessPointCommand)).toHaveLength(1);
    expect(filesMock.commandCalls(DeleteMountTargetCommand)).toHaveLength(1);
    expect(filesMock.commandCalls(DeleteFileSystemCommand)).toHaveLength(1);
  });

  it('should send no version with the first synchronization rules', async () => {
    const response = await callRoute(routes(), `${FILE_SYSTEM_PATH}/synchronization`, 'PUT', {
      importRules: [IMPORT_RULE],
      expirationDays: 30,
    });

    expect(response.status).toBe(204);
    expect(
      filesMock.commandCalls(PutSynchronizationConfigurationCommand)[0]?.args[0].input,
    ).toEqual({
      fileSystemId: FILE_SYSTEM_ID,
      latestVersionNumber: undefined,
      importDataRules: [IMPORT_RULE],
      expirationDataRules: [{ daysAfterLastAccess: 30 }],
    });
  });

  it('should send the current version when the synchronization rules change', async () => {
    filesMock.on(GetSynchronizationConfigurationCommand).resolves({
      latestVersionNumber: 4,
      importDataRules: [IMPORT_RULE],
      expirationDataRules: [{ daysAfterLastAccess: 30 }],
    });

    await callRoute(routes(), `${FILE_SYSTEM_PATH}/synchronization`, 'PUT', {
      importRules: [IMPORT_RULE],
      expirationDays: 7,
    });

    expect(
      filesMock.commandCalls(PutSynchronizationConfigurationCommand)[0]?.args[0].input
        .latestVersionNumber,
    ).toBe(4);
  });

  it.each([
    ['the version that the page read', { importRules: [], expirationDays: 30, version: 3 }, 3],
    ['no version when the page showed the default rules', null, undefined],
  ])('should send %s, so that S3 refuses an outdated save', async (_label, loaded, version) => {
    filesMock
      .on(PutSynchronizationConfigurationCommand)
      .rejects(awsError('ConflictException', 409));

    const response = await callRoute(routes(), `${FILE_SYSTEM_PATH}/synchronization`, 'PUT', {
      importRules: [IMPORT_RULE],
      expirationDays: 7,
      loaded,
    });

    expect(response).toMatchObject({
      status: 409,
      body: { error: { code: 'ChangedSinceOpened' } },
    });
    expect(
      filesMock.commandCalls(PutSynchronizationConfigurationCommand)[0]?.args[0].input
        .latestVersionNumber,
    ).toBe(version);
  });

  it('should add and remove only the security groups that the user chose', async () => {
    filesMock
      .on(GetMountTargetCommand)
      .resolves({ mountTargetId: MOUNT_TARGET_ID, securityGroups: ['sg-1', 'sg-2', 'sg-new'] });
    filesMock.on(UpdateMountTargetCommand).resolves({});

    const response = await callRoute(
      routes(),
      `${FILE_SYSTEM_PATH}/mount-targets/${MOUNT_TARGET_ID}/security-groups`,
      'PUT',
      { securityGroupIds: ['sg-1', 'sg-3'], loaded: ['sg-1', 'sg-2'] },
    );

    expect(response.status).toBe(204);
    expect(filesMock.commandCalls(UpdateMountTargetCommand)[0]?.args[0].input).toEqual({
      mountTargetId: MOUNT_TARGET_ID,
      securityGroups: ['sg-1', 'sg-new', 'sg-3'],
    });
  });

  it('should remove the tags that are gone and set the others', async () => {
    const response = await callRoute(routes(), `${FILE_SYSTEM_PATH}/tags`, 'PUT', {
      tags: { team: 's3' },
    });

    expect(response.status).toBe(204);
    expect(filesMock.commandCalls(UntagResourceCommand)[0]?.args[0].input.tagKeys).toEqual([
      'Name',
    ]);
    expect(filesMock.commandCalls(TagResourceCommand)[0]?.args[0].input.tags).toEqual([
      { key: 'team', value: 's3' },
    ]);
  });

  it('should pass the owner of a new root directory to the access point', async () => {
    filesMock.on(CreateAccessPointCommand).resolves({ accessPointId: 'fsap-2' });

    const response = await callRoute(routes(), `${FILE_SYSTEM_PATH}/access-points`, 'POST', {
      posixUser: { uid: 1000, gid: 1000 },
      rootDirectory: {
        path: '/app',
        creation: { ownerUid: 1000, ownerGid: 1000, permissions: '755' },
      },
    });

    expect(response).toEqual({ status: 201, body: { accessPoint: { id: 'fsap-2' } } });
    expect(filesMock.commandCalls(CreateAccessPointCommand)[0]?.args[0].input).toMatchObject({
      posixUser: { uid: 1000, gid: 1000 },
      rootDirectory: {
        path: '/app',
        creationPermissions: { ownerUid: 1000, ownerGid: 1000, permissions: '755' },
      },
    });
  });

  it('should answer 404 for IDs that do not have the form of one', async () => {
    const malformed = (member: string) =>
      awsError(
        'ValidationException',
        400,
        `1 validation error detected: Value 'x' at '${member}' failed to satisfy constraint`,
      );
    filesMock
      .on(GetAccessPointCommand)
      .rejects(malformed('accessPointId'))
      .on(GetFileSystemCommand)
      .rejects(malformed('fileSystemId'));

    const accessPoint = await callRoute(routes(), `${FILE_SYSTEM_PATH}/access-points/fsap-nope`);
    const fileSystem = await callRoute(routes(), '/file-systems/fs-nope');

    expect(accessPoint.status).toBe(404);
    expect(fileSystem.status).toBe(404);
  });

  it('should describe an access point with its tags and client token', async () => {
    filesMock.on(GetAccessPointCommand).resolves({
      accessPointId: 'fsap-2',
      accessPointArn: 'arn:fsap-2',
      fileSystemId: FILE_SYSTEM_ID,
      status: 'available',
      ownerId: '000000000000',
      clientToken: 'token-1',
      name: 'web',
      posixUser: { uid: 1000, gid: 1000 },
      rootDirectory: {
        path: '/app',
        creationPermissions: { ownerUid: 1000, ownerGid: 1000, permissions: '755' },
      },
      tags: [{ key: 'Name', value: 'web' }],
    });

    const response = await callRoute(routes(), `${FILE_SYSTEM_PATH}/access-points/fsap-2`);

    expect(response).toEqual({
      status: 200,
      body: {
        accessPoint: {
          id: 'fsap-2',
          arn: 'arn:fsap-2',
          name: 'web',
          status: 'available',
          posixUser: { uid: 1000, gid: 1000 },
          rootDirectory: {
            path: '/app',
            creation: { ownerUid: 1000, ownerGid: 1000, permissions: '755' },
          },
          fileSystemId: FILE_SYSTEM_ID,
          ownerId: '000000000000',
          clientToken: 'token-1',
          tags: { Name: 'web' },
        },
      },
    });
  });

  it('should not find an access point of another file system or change its tags', async () => {
    filesMock.on(GetAccessPointCommand).resolves({
      accessPointId: 'fsap-3',
      fileSystemId: 'fs-22222222222222222',
    });

    const read = await callRoute(routes(), `${FILE_SYSTEM_PATH}/access-points/fsap-3`);
    const tagged = await callRoute(
      routes(),
      `${FILE_SYSTEM_PATH}/access-points/fsap-3/tags`,
      'PUT',
      { tags: { team: 's3' } },
    );

    expect(read.status).toBe(404);
    expect(tagged.status).toBe(404);
    expect(filesMock.commandCalls(TagResourceCommand)).toHaveLength(0);
  });
});
