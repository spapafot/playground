import {
  GetPublicAccessBlockCommand,
  PutPublicAccessBlockCommand,
  S3ControlClient,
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
import { createAccountSettingsRoutes } from './routes.js';

const controlMock = mockClient(S3ControlClient);

function routes() {
  return withApiErrors(createAccountSettingsRoutes(createTestAreaContext()));
}

describe('S3 account settings routes', () => {
  beforeEach(() => {
    controlMock.reset();
    controlMock
      .on(GetPublicAccessBlockCommand)
      .rejects(awsError('NoSuchPublicAccessBlockConfiguration', 404));
  });

  it('should read an account without settings as blocking nothing', async () => {
    const response = await callRoute(routes(), '/account-settings');

    expect(response).toEqual({
      status: 200,
      body: {
        settings: {
          publicAccessBlock: {
            blockPublicAcls: false,
            ignorePublicAcls: false,
            blockPublicPolicy: false,
            restrictPublicBuckets: false,
          },
        },
      },
    });
  });

  it('should save the four settings for the account', async () => {
    controlMock.on(PutPublicAccessBlockCommand).resolves({});

    const response = await callRoute(routes(), '/account-settings/public-access-block', 'PUT', {
      blockPublicAcls: true,
      ignorePublicAcls: false,
      blockPublicPolicy: true,
      restrictPublicBuckets: false,
    });

    expect(response.status).toBe(204);
    expect(controlMock.commandCalls(PutPublicAccessBlockCommand)[0]?.args[0].input).toEqual({
      AccountId: TEST_ACCOUNT_ID,
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        IgnorePublicAcls: false,
        BlockPublicPolicy: true,
        RestrictPublicBuckets: false,
      },
    });
  });

  it('should keep the settings that a request leaves out', async () => {
    controlMock.on(PutPublicAccessBlockCommand).resolves({});
    controlMock.on(GetPublicAccessBlockCommand).resolves({
      PublicAccessBlockConfiguration: { BlockPublicPolicy: true, RestrictPublicBuckets: true },
    });

    const response = await callRoute(routes(), '/account-settings/public-access-block', 'PUT', {
      restrictPublicBuckets: false,
    });

    expect(response.status).toBe(204);
    const { input } = controlMock.commandCalls(PutPublicAccessBlockCommand)[0]!.args[0];
    expect(input.PublicAccessBlockConfiguration).toEqual({
      BlockPublicAcls: false,
      IgnorePublicAcls: false,
      BlockPublicPolicy: true,
      RestrictPublicBuckets: false,
    });
  });

  it('should refuse a request without a setting', async () => {
    const path = '/account-settings/public-access-block';

    const response = await callRoute(routes(), path, 'PUT', {});

    expect(response.status).toBe(400);
  });
});
