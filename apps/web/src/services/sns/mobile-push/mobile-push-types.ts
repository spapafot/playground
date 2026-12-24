export type Platform = 'ADM' | 'APNS' | 'APNS_SANDBOX' | 'Baidu' | 'GCM' | 'MPNS' | 'WNS';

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
  /** Only the events that changed. */
  eventTopics?: Partial<EventTopics>;
}

export interface PlatformEndpoint {
  arn: string;
  id: string;
  token: string;
  enabled: boolean;
  userData: string;
}

export interface EndpointInput {
  token: string;
  userData: string;
}

/** Only what changed. */
export interface UpdateEndpointInput extends Partial<EndpointInput> {
  enabled?: boolean;
}
