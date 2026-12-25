import { AdminListUserAuthEventsCommand } from '@aws-sdk/client-cognito-identity-provider';
import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';

import { listUserAuthEvents } from './user-events-service.js';

const cognitoMock = mockClient(CognitoIdentityProviderClient);
const client = cognitoMock as unknown as CognitoIdentityProviderClient;
const CREATED = new Date('2026-11-20T10:00:00Z');

beforeEach(() => cognitoMock.reset());

describe('listUserAuthEvents', () => {
  it('should map the risk, origin, challenges and feedback of an event', async () => {
    cognitoMock.on(AdminListUserAuthEventsCommand).resolves({
      AuthEvents: [
        {
          EventId: 'event-1',
          EventType: 'SignIn',
          CreationDate: CREATED,
          EventResponse: 'Fail',
          EventRisk: { RiskDecision: 'Block', RiskLevel: 'High' },
          ChallengeResponses: [{ ChallengeName: 'Password', ChallengeResponse: 'Failure' }],
          EventContextData: { IpAddress: '203.0.113.9' },
          EventFeedback: { FeedbackValue: 'Invalid', Provider: 'Admin', FeedbackDate: CREATED },
        },
      ],
      NextToken: 'more',
    });

    const page = await listUserAuthEvents(client, 'us-east-1_Pool', 'ana', undefined);

    expect(page).toEqual({
      authEvents: [
        {
          eventId: 'event-1',
          eventType: 'SignIn',
          creationDate: '2026-11-20T10:00:00.000Z',
          eventResponse: 'Fail',
          riskDecision: 'Block',
          riskLevel: 'High',
          compromisedCredentialsDetected: false,
          challenges: [{ name: 'Password', response: 'Failure' }],
          ipAddress: '203.0.113.9',
          deviceName: null,
          city: null,
          country: null,
          feedback: { value: 'Invalid', provider: 'Admin', date: '2026-11-20T10:00:00.000Z' },
        },
      ],
      nextToken: 'more',
    });
  });

  it('should ask for the next page and map an event with an ID only', async () => {
    cognitoMock.on(AdminListUserAuthEventsCommand).resolves({ AuthEvents: [{ EventId: 'e' }] });

    const page = await listUserAuthEvents(client, 'us-east-1_Pool', 'ana', 'token');

    expect(cognitoMock.commandCalls(AdminListUserAuthEventsCommand)[0]?.args[0].input).toEqual({
      UserPoolId: 'us-east-1_Pool',
      Username: 'ana',
      MaxResults: 60,
      NextToken: 'token',
    });
    expect(page.nextToken).toBeNull();
    expect(page.authEvents[0]).toMatchObject({ ipAddress: null, challenges: [], feedback: null });
  });
});
