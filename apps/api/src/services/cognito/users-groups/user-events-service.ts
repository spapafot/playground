import {
  AdminListUserAuthEventsCommand,
  AdminUpdateAuthEventFeedbackCommand,
  type AuthEventType,
  type CognitoIdentityProviderClient,
} from '@aws-sdk/client-cognito-identity-provider';

const PAGE_SIZE = 60;

export const EVENT_FEEDBACK_VALUES = ['Valid', 'Invalid'] as const;
export type EventFeedback = (typeof EVENT_FEEDBACK_VALUES)[number];

export interface UserAuthEvent {
  eventId: string;
  /** "SignIn", "SignUp", "ForgotPassword", ... */
  eventType: string | null;
  creationDate: string | null;
  /** "Pass", "Fail" or "InProgress". */
  eventResponse: string | null;
  /** "NoRisk", "AccountTakeover" or "Block". */
  riskDecision: string | null;
  /** "Low", "Medium" or "High", only for a risk. */
  riskLevel: string | null;
  compromisedCredentialsDetected: boolean;
  challenges: { name: string; response: string }[];
  ipAddress: string | null;
  deviceName: string | null;
  city: string | null;
  country: string | null;
  feedback: { value: string; provider: string; date: string | null } | null;
}

export interface UserAuthEventPage {
  authEvents: UserAuthEvent[];
  nextToken: string | null;
}

export function toAuthEventDto(event: AuthEventType): UserAuthEvent {
  const { EventRisk: risk, EventContextData: origin, EventFeedback: feedback } = event;
  return {
    eventId: event.EventId ?? '',
    eventType: event.EventType ?? null,
    creationDate: event.CreationDate?.toISOString() ?? null,
    eventResponse: event.EventResponse ?? null,
    riskDecision: risk?.RiskDecision ?? null,
    riskLevel: risk?.RiskLevel ?? null,
    compromisedCredentialsDetected: risk?.CompromisedCredentialsDetected ?? false,
    challenges: (event.ChallengeResponses ?? []).map((challenge) => ({
      name: challenge.ChallengeName ?? '',
      response: challenge.ChallengeResponse ?? '',
    })),
    ipAddress: origin?.IpAddress ?? null,
    deviceName: origin?.DeviceName ?? null,
    city: origin?.City ?? null,
    country: origin?.Country ?? null,
    feedback: feedback
      ? {
          value: feedback.FeedbackValue ?? '',
          provider: feedback.Provider ?? '',
          date: feedback.FeedbackDate?.toISOString() ?? null,
        }
      : null,
  };
}

/** Answers UserPoolAddOnNotEnabledException while the pool's threat protection is off. */
export async function listUserAuthEvents(
  client: CognitoIdentityProviderClient,
  poolId: string,
  userName: string,
  nextToken: string | undefined,
): Promise<UserAuthEventPage> {
  const page = await client.send(
    new AdminListUserAuthEventsCommand({
      UserPoolId: poolId,
      Username: userName,
      MaxResults: PAGE_SIZE,
      NextToken: nextToken,
    }),
  );
  return {
    authEvents: (page.AuthEvents ?? []).map(toAuthEventDto),
    nextToken: page.NextToken ?? null,
  };
}

export async function setAuthEventFeedback(
  client: CognitoIdentityProviderClient,
  poolId: string,
  userName: string,
  eventId: string,
  feedback: EventFeedback,
): Promise<void> {
  await client.send(
    new AdminUpdateAuthEventFeedbackCommand({
      UserPoolId: poolId,
      Username: userName,
      EventId: eventId,
      FeedbackValue: feedback,
    }),
  );
}
