import {
  CreatePlatformApplicationCommand,
  CreatePlatformEndpointCommand,
  DeleteEndpointCommand,
  DeletePlatformApplicationCommand,
  GetEndpointAttributesCommand,
  GetPlatformApplicationAttributesCommand,
  paginateListEndpointsByPlatformApplication,
  paginateListPlatformApplications,
  SetEndpointAttributesCommand,
  SetPlatformApplicationAttributesCommand,
  type SNSClient,
} from '@aws-sdk/client-sns';

export const PLATFORMS = ['ADM', 'APNS', 'APNS_SANDBOX', 'Baidu', 'GCM', 'MPNS', 'WNS'] as const;

export type Platform = (typeof PLATFORMS)[number];

/** The topics that hear about the endpoints of an application. */
export interface EventTopics {
  endpointCreated: string | null;
  endpointUpdated: string | null;
  endpointDeleted: string | null;
}

export interface PlatformApplication {
  arn: string;
  name: string;
  platform: string;
  enabled: boolean;
  /** Set for Apple applications that use token-based credentials. */
  appleTeamId: string | null;
  appleBundleId: string | null;
  eventTopics: EventTopics;
}

export interface PlatformCredentials {
  /** The secret the push service issued: an API key, a client secret or a private key. */
  credential: string;
  /** The public half: a client ID, a certificate or a signing key ID. Firebase has none. */
  principal?: string;
  appleTeamId?: string;
  appleBundleId?: string;
}

export interface CreatePlatformApplicationInput extends PlatformCredentials {
  name: string;
  platform: Platform;
}

export interface UpdatePlatformApplicationInput {
  credentials?: PlatformCredentials;
  /** Only the events that the user changed. */
  eventTopics?: Partial<EventTopics>;
}

export interface PlatformEndpoint {
  arn: string;
  /** Last part of the ARN, the console's endpoint ID. */
  id: string;
  token: string;
  enabled: boolean;
  userData: string;
}

export interface CreatePlatformEndpointInput {
  token: string;
  userData?: string;
}

export interface UpdatePlatformEndpointInput {
  token?: string;
  enabled?: boolean;
  userData?: string;
}

type Attributes = Record<string, string>;

/** arn:aws:sns:<region>:<account>:app/<platform>/<name> */
function platformApplicationParts(arn: string): { platform: string; name: string } {
  const [, platform = '', name = ''] = arn.slice(arn.lastIndexOf(':') + 1).split('/');
  return { platform, name };
}

export function toPlatformApplication(arn: string, attributes: Attributes): PlatformApplication {
  return {
    arn,
    ...platformApplicationParts(arn),
    enabled: attributes.Enabled === 'true',
    appleTeamId: attributes.ApplePlatformTeamID || null,
    appleBundleId: attributes.ApplePlatformBundleID || null,
    eventTopics: {
      endpointCreated: attributes.EventEndpointCreated || null,
      endpointUpdated: attributes.EventEndpointUpdated || null,
      endpointDeleted: attributes.EventEndpointDeleted || null,
    },
  };
}

export function toPlatformEndpoint(arn: string, attributes: Attributes): PlatformEndpoint {
  return {
    arn,
    id: arn.slice(arn.lastIndexOf('/') + 1),
    token: attributes.Token ?? '',
    enabled: attributes.Enabled === 'true',
    userData: attributes.CustomUserData ?? '',
  };
}

function credentialAttributes(credentials: PlatformCredentials): Attributes {
  return {
    PlatformCredential: credentials.credential,
    ...(credentials.principal ? { PlatformPrincipal: credentials.principal } : {}),
    ...(credentials.appleTeamId ? { ApplePlatformTeamID: credentials.appleTeamId } : {}),
    ...(credentials.appleBundleId ? { ApplePlatformBundleID: credentials.appleBundleId } : {}),
  };
}

const EVENT_TOPIC_ATTRIBUTES: Record<keyof EventTopics, string> = {
  endpointCreated: 'EventEndpointCreated',
  endpointUpdated: 'EventEndpointUpdated',
  endpointDeleted: 'EventEndpointDeleted',
};

/** Only the given events, as SNS keeps the others. An empty value stops the notifications. */
function eventTopicAttributes(eventTopics: Partial<EventTopics>): Attributes {
  return Object.fromEntries(
    Object.entries(eventTopics)
      .filter(([, topicArn]) => topicArn !== undefined)
      .map(([event, topicArn]) => [
        EVENT_TOPIC_ATTRIBUTES[event as keyof EventTopics],
        topicArn ?? '',
      ]),
  );
}

export async function listPlatformApplications(client: SNSClient): Promise<PlatformApplication[]> {
  const applications: PlatformApplication[] = [];
  for await (const page of paginateListPlatformApplications({ client }, {})) {
    for (const application of page.PlatformApplications ?? []) {
      applications.push(
        toPlatformApplication(
          application.PlatformApplicationArn ?? '',
          application.Attributes ?? {},
        ),
      );
    }
  }
  return applications;
}

export async function getPlatformApplication(
  client: SNSClient,
  arn: string,
): Promise<PlatformApplication> {
  const response = await client.send(
    new GetPlatformApplicationAttributesCommand({ PlatformApplicationArn: arn }),
  );
  return toPlatformApplication(arn, response.Attributes ?? {});
}

export async function createPlatformApplication(
  client: SNSClient,
  { name, platform, ...credentials }: CreatePlatformApplicationInput,
): Promise<string> {
  const response = await client.send(
    new CreatePlatformApplicationCommand({
      Name: name,
      Platform: platform,
      Attributes: credentialAttributes(credentials),
    }),
  );
  return response.PlatformApplicationArn ?? '';
}

export async function updatePlatformApplication(
  client: SNSClient,
  arn: string,
  { credentials, eventTopics }: UpdatePlatformApplicationInput,
): Promise<void> {
  await client.send(
    new SetPlatformApplicationAttributesCommand({
      PlatformApplicationArn: arn,
      Attributes: {
        ...(credentials ? credentialAttributes(credentials) : {}),
        ...(eventTopics ? eventTopicAttributes(eventTopics) : {}),
      },
    }),
  );
}

export async function deletePlatformApplication(client: SNSClient, arn: string): Promise<void> {
  await client.send(new DeletePlatformApplicationCommand({ PlatformApplicationArn: arn }));
}

export async function listPlatformEndpoints(
  client: SNSClient,
  applicationArn: string,
): Promise<PlatformEndpoint[]> {
  const endpoints: PlatformEndpoint[] = [];
  const pages = paginateListEndpointsByPlatformApplication(
    { client },
    { PlatformApplicationArn: applicationArn },
  );
  for await (const page of pages) {
    for (const endpoint of page.Endpoints ?? []) {
      endpoints.push(toPlatformEndpoint(endpoint.EndpointArn ?? '', endpoint.Attributes ?? {}));
    }
  }
  return endpoints;
}

export async function createPlatformEndpoint(
  client: SNSClient,
  applicationArn: string,
  input: CreatePlatformEndpointInput,
): Promise<string> {
  const response = await client.send(
    new CreatePlatformEndpointCommand({
      PlatformApplicationArn: applicationArn,
      Token: input.token,
      CustomUserData: input.userData || undefined,
    }),
  );
  return response.EndpointArn ?? '';
}

export async function updatePlatformEndpoint(
  client: SNSClient,
  endpointArn: string,
  input: UpdatePlatformEndpointInput,
): Promise<void> {
  await client.send(
    new SetEndpointAttributesCommand({
      EndpointArn: endpointArn,
      Attributes: {
        ...(input.token === undefined ? {} : { Token: input.token }),
        ...(input.enabled === undefined ? {} : { Enabled: String(input.enabled) }),
        ...(input.userData === undefined ? {} : { CustomUserData: input.userData }),
      },
    }),
  );
}

export async function deletePlatformEndpoint(
  client: SNSClient,
  endpointArn: string,
): Promise<void> {
  // DeleteEndpoint succeeds for an unknown ARN; this lookup turns that into a 404
  await client.send(new GetEndpointAttributesCommand({ EndpointArn: endpointArn }));
  await client.send(new DeleteEndpointCommand({ EndpointArn: endpointArn }));
}
