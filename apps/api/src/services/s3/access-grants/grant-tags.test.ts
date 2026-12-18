import {
  GetAccessGrantCommand,
  GetAccessGrantsLocationCommand,
  ListTagsForResourceCommand,
  S3ControlClient,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-s3-control';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestAreaContext, withApiErrors } from '../shared/area-test-context.js';
import { createAccessGrantsRoutes } from './routes.js';

const controlMock = mockClient(S3ControlClient);
const LOCATION_ARN = 'arn:aws:s3:us-east-1:000000000000:access-grants/default/location/loc-1';
const GRANT_ARN = 'arn:aws:s3:us-east-1:000000000000:access-grants/default/grant/grant-1';

function routes() {
  return withApiErrors(createAccessGrantsRoutes(createTestAreaContext()));
}

describe('S3 Access Grants location and grant tags', () => {
  beforeEach(() => {
    controlMock.reset();
    controlMock
      .on(GetAccessGrantsLocationCommand)
      .resolves({ AccessGrantsLocationArn: LOCATION_ARN })
      .on(GetAccessGrantCommand)
      .resolves({ AccessGrantArn: GRANT_ARN })
      .on(ListTagsForResourceCommand)
      .resolves({ Tags: [{ Key: 'team', Value: 's3' }] });
  });

  it('should read the tags of a location by its ARN', async () => {
    const response = await callRoute(routes(), '/access-grants/locations/loc-1/tags');

    expect(response).toEqual({ status: 200, body: { tags: { team: 's3' } } });
    expect(controlMock.commandCalls(ListTagsForResourceCommand)[0]?.args[0].input).toMatchObject({
      ResourceArn: LOCATION_ARN,
    });
  });

  it('should replace the tags of a grant', async () => {
    controlMock.on(TagResourceCommand).resolves({}).on(UntagResourceCommand).resolves({});

    const response = await callRoute(routes(), '/access-grants/grants/grant-1/tags', 'PUT', {
      tags: { owner: 'data' },
    });

    expect(response.status).toBe(204);
    expect(controlMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toMatchObject({
      ResourceArn: GRANT_ARN,
      TagKeys: ['team'],
    });
    expect(controlMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toMatchObject({
      ResourceArn: GRANT_ARN,
      Tags: [{ Key: 'owner', Value: 'data' }],
    });
  });
});
