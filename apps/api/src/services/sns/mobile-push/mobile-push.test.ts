import {
  CreatePlatformApplicationCommand,
  GetPlatformApplicationAttributesCommand,
  ListPlatformApplicationsCommand,
  SetEndpointAttributesCommand,
  SetPlatformApplicationAttributesCommand,
  SNSClient,
} from '@aws-sdk/client-sns';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestContext } from '../sns-test-context.js';
import { toPlatformEndpoint } from './mobile-push-service.js';
import { createMobilePushRoutes } from './routes.js';

const APPLICATION_ARN = 'arn:aws:sns:us-east-1:000000000000:app/APNS/shop';
const ENDPOINT_ARN = 'arn:aws:sns:us-east-1:000000000000:endpoint/APNS/shop/1a2b';
const TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:device-events';
const APPLICATION_PATH = `/platform-applications/${encodeURIComponent(APPLICATION_ARN)}`;

const snsMock = mockClient(SNSClient);
const routes = createMobilePushRoutes(createTestContext());

function send(path: string, method: string, body: unknown) {
  return routes.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('mobile push', () => {
  beforeEach(() => {
    snsMock.reset();
  });

  it('should read the platform and name of an application from its ARN', async () => {
    // Arrange
    snsMock.on(ListPlatformApplicationsCommand).resolves({
      PlatformApplications: [
        {
          PlatformApplicationArn: APPLICATION_ARN,
          Attributes: {
            Enabled: 'true',
            ApplePlatformTeamID: 'TEAM',
            EventEndpointCreated: TOPIC_ARN,
            EventEndpointDeleted: '',
          },
        },
      ],
    });

    // Act
    const response = await routes.request('/platform-applications');

    // Assert
    expect(await response.json()).toEqual({
      platformApplications: [
        {
          arn: APPLICATION_ARN,
          name: 'shop',
          platform: 'APNS',
          enabled: true,
          appleTeamId: 'TEAM',
          appleBundleId: null,
          eventTopics: {
            endpointCreated: TOPIC_ARN,
            endpointUpdated: null,
            endpointDeleted: null,
          },
        },
      ],
    });
  });

  it('should send only the credentials the platform needs', async () => {
    // Arrange
    snsMock
      .on(CreatePlatformApplicationCommand)
      .resolves({ PlatformApplicationArn: APPLICATION_ARN });

    // Act
    const response = await send('/platform-applications', 'POST', {
      name: 'shop',
      platform: 'GCM',
      credential: 'api-key',
    });

    // Assert
    expect(response.status).toBe(201);
    expect(snsMock.commandCalls(CreatePlatformApplicationCommand)[0]?.args[0].input).toEqual({
      Name: 'shop',
      Platform: 'GCM',
      Attributes: { PlatformCredential: 'api-key' },
    });
  });

  it('should clear the topics that were left out of the event notifications', async () => {
    // Arrange
    snsMock.on(SetPlatformApplicationAttributesCommand).resolves({});

    // Act
    const response = await send(APPLICATION_PATH, 'PATCH', {
      eventTopics: {
        endpointCreated: TOPIC_ARN,
        endpointUpdated: null,
        endpointDeleted: null,
      },
    });

    // Assert
    expect(response.status).toBe(204);
    expect(
      snsMock.commandCalls(SetPlatformApplicationAttributesCommand)[0]?.args[0].input.Attributes,
    ).toEqual({
      EventEndpointCreated: TOPIC_ARN,
      EventEndpointUpdated: '',
      EventEndpointDeleted: '',
    });
  });

  it('should keep the topics of the events that the request does not name', async () => {
    // Arrange
    snsMock.on(SetPlatformApplicationAttributesCommand).resolves({});

    // Act
    const response = await send(APPLICATION_PATH, 'PATCH', {
      eventTopics: { endpointUpdated: TOPIC_ARN },
    });

    // Assert
    expect(response.status).toBe(204);
    expect(
      snsMock.commandCalls(SetPlatformApplicationAttributesCommand)[0]?.args[0].input.Attributes,
    ).toEqual({ EventEndpointUpdated: TOPIC_ARN });
  });

  it('should change only the endpoint attributes that were sent', async () => {
    // Arrange
    snsMock.on(SetEndpointAttributesCommand).resolves({});

    // Act
    await send(`/platform-endpoints/${encodeURIComponent(ENDPOINT_ARN)}`, 'PATCH', {
      enabled: false,
    });

    // Assert
    expect(snsMock.commandCalls(SetEndpointAttributesCommand)[0]?.args[0].input).toEqual({
      EndpointArn: ENDPOINT_ARN,
      Attributes: { Enabled: 'false' },
    });
  });

  it('should take the endpoint ID from the last part of its ARN', () => {
    expect(toPlatformEndpoint(ENDPOINT_ARN, { Token: 'device', Enabled: 'true' })).toEqual({
      arn: ENDPOINT_ARN,
      id: '1a2b',
      token: 'device',
      enabled: true,
      userData: '',
    });
  });

  it.each([
    ['an unknown platform', { name: 'shop', platform: 'PALM', credential: 'x' }],
    ['a name with spaces', { name: 'my shop', platform: 'GCM', credential: 'x' }],
    ['a missing credential', { name: 'shop', platform: 'GCM' }],
  ])('should refuse an application with %s', async (_case, body) => {
    const response = await send('/platform-applications', 'POST', body);

    expect(response.status).toBe(400);
    expect(snsMock.calls()).toHaveLength(0);
  });

  it('should look an application up before deleting it', async () => {
    // Arrange
    const notFound = Object.assign(new Error('PlatformApplication does not exist'), {
      name: 'NotFoundException',
    });
    snsMock.on(GetPlatformApplicationAttributesCommand).rejects(notFound);

    // Act
    const response = await routes.request(APPLICATION_PATH, { method: 'DELETE' });

    // Assert
    expect(response.status).toBe(500);
    expect(snsMock.calls()).toHaveLength(1);
  });
});
