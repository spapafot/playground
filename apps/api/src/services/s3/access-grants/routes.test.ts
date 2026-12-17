import {
  CreateAccessGrantCommand,
  CreateAccessGrantsInstanceCommand,
  CreateAccessGrantsLocationCommand,
  DeleteAccessGrantsInstanceCommand,
  GetAccessGrantsInstanceCommand,
  GetAccessGrantsInstanceResourcePolicyCommand,
  ListAccessGrantsCommand,
  ListTagsForResourceCommand,
  S3ControlClient,
  UpdateAccessGrantsLocationCommand,
} from '@aws-sdk/client-s3-control';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  awsError,
  callRoute,
  createTestAreaContext,
  TEST_ACCOUNT_ID,
  withApiErrors,
} from '../shared/area-test-context.js';
import { createAccessGrantsRoutes } from './routes.js';

const controlMock = mockClient(S3ControlClient);
const INSTANCE_ARN = 'arn:aws:s3:us-east-1:000000000000:access-grants/default';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/grants';

function routes() {
  return withApiErrors(createAccessGrantsRoutes(createTestAreaContext()));
}

describe('S3 Access Grants routes', () => {
  beforeEach(() => {
    controlMock.reset();
    controlMock.on(GetAccessGrantsInstanceCommand).resolves({
      AccessGrantsInstanceId: 'default',
      AccessGrantsInstanceArn: INSTANCE_ARN,
      CreatedAt: new Date('2026-12-01T10:00:00Z'),
    });
    controlMock
      .on(GetAccessGrantsInstanceResourcePolicyCommand)
      .rejects(awsError('AccessGrantsInstanceResourcePolicyNotExists', 404))
      .on(ListTagsForResourceCommand)
      .resolves({ Tags: [{ Key: 'team', Value: 's3' }] });
  });

  it('should answer null while the account has no instance', async () => {
    controlMock
      .on(GetAccessGrantsInstanceCommand)
      .rejects(awsError('AccessGrantsInstanceNotExistsError', 404));

    const response = await callRoute(routes(), '/access-grants/instance');

    expect(response).toEqual({ status: 200, body: { instance: null } });
  });

  it('should describe the instance with its tags', async () => {
    const response = await callRoute(routes(), '/access-grants/instance');

    expect(response.body).toEqual({
      instance: {
        id: 'default',
        arn: INSTANCE_ARN,
        creationDate: '2026-12-01T10:00:00.000Z',
        policy: null,
        tags: { team: 's3' },
      },
    });
  });

  it('should create the instance without an empty tag list', async () => {
    controlMock.on(CreateAccessGrantsInstanceCommand).resolves({});

    const response = await callRoute(routes(), '/access-grants/instance', 'POST', {});

    expect(response.status).toBe(201);
    expect(controlMock.commandCalls(CreateAccessGrantsInstanceCommand)[0]?.args[0].input).toEqual({
      AccountId: TEST_ACCOUNT_ID,
      Tags: undefined,
    });
  });

  it('should pass on why an instance in use is not deleted', async () => {
    controlMock
      .on(DeleteAccessGrantsInstanceCommand)
      .rejects(awsError('AccessGrantsInstanceNotEmptyError', 400, 'Instance is not empty'));

    const response = await callRoute(routes(), '/access-grants/instance', 'DELETE');

    expect(response).toMatchObject({
      status: 400,
      body: { error: { message: 'Instance is not empty' } },
    });
  });

  it('should register a location and change its role', async () => {
    controlMock.on(CreateAccessGrantsLocationCommand).resolves({ AccessGrantsLocationId: 'l-1' });
    controlMock.on(UpdateAccessGrantsLocationCommand).resolves({});

    const created = await callRoute(routes(), '/access-grants/locations', 'POST', {
      scope: 's3://demo/logs/',
      roleArn: ROLE_ARN,
    });
    const updated = await callRoute(routes(), '/access-grants/locations/l-1', 'PUT', {
      roleArn: `${ROLE_ARN}2`,
    });

    expect(created).toEqual({ status: 201, body: { location: { id: 'l-1' } } });
    expect(updated.status).toBe(204);
    expect(
      controlMock.commandCalls(UpdateAccessGrantsLocationCommand)[0]?.args[0].input,
    ).toMatchObject({ AccessGrantsLocationId: 'l-1', IAMRoleArn: `${ROLE_ARN}2` });
  });

  it('should refuse a location that is no S3 URI', async () => {
    const response = await callRoute(routes(), '/access-grants/locations', 'POST', {
      scope: 'demo',
      roleArn: ROLE_ARN,
    });

    expect(response.status).toBe(400);
  });

  it('should list the grants of every page', async () => {
    const grant = {
      AccessGrantsLocationId: 'default',
      Permission: 'READ',
      Grantee: { GranteeType: 'DIRECTORY_USER', GranteeIdentifier: 'jane' },
      GrantScope: 's3://demo/*',
    } as const;
    controlMock
      .on(ListAccessGrantsCommand)
      .resolvesOnce({ AccessGrantsList: [{ ...grant, AccessGrantId: 'g-1' }], NextToken: 'n' })
      .resolves({ AccessGrantsList: [{ ...grant, AccessGrantId: 'g-2' }] });

    const response = await callRoute(routes(), '/access-grants/grants');

    expect(response.body).toMatchObject({
      grants: [
        { id: 'g-1', granteeType: 'DIRECTORY_USER', granteeId: 'jane', scope: 's3://demo/*' },
        { id: 'g-2' },
      ],
    });
  });

  it('should create a grant for one object', async () => {
    controlMock.on(CreateAccessGrantCommand).resolves({ AccessGrantId: 'g-1' });

    const response = await callRoute(routes(), '/access-grants/grants', 'POST', {
      locationId: 'l-1',
      subprefix: 'report.csv',
      isObject: true,
      permission: 'READ',
      granteeType: 'IAM',
      granteeId: ROLE_ARN,
    });

    expect(response).toEqual({ status: 201, body: { grant: { id: 'g-1' } } });
    expect(controlMock.commandCalls(CreateAccessGrantCommand)[0]?.args[0].input).toEqual({
      AccountId: TEST_ACCOUNT_ID,
      AccessGrantsLocationId: 'l-1',
      AccessGrantsLocationConfiguration: { S3SubPrefix: 'report.csv' },
      S3PrefixType: 'Object',
      Permission: 'READ',
      Grantee: { GranteeType: 'IAM', GranteeIdentifier: ROLE_ARN },
    });
  });
});
