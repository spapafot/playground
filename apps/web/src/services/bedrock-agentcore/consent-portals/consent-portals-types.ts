/** Shapes of the consent portal routes (apps/api/src/services/bedrock-agentcore/consent-portals). */

export interface ConsentPortalSummary {
  id: string;
  arn: string;
  name: string;
  status: string | null;
  gatewayId: string | null;
  url: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

/** Where the users of a portal sign in. */
export interface PortalIdentityProvider {
  credentialProviderArn: string;
  scopes: string[];
  audience: string | null;
}

export interface ConsentPortal extends ConsentPortalSummary {
  description: string | null;
  statusReason: string | null;
  identityProvider: PortalIdentityProvider;
  roleArn: string | null;
}

export interface CreateConsentPortalInput {
  name: string;
  description?: string;
  gatewayId: string;
  identityProvider: PortalIdentityProvider;
  roleArn: string;
}

/** Only what the user changed, with what the page was opened with. */
export interface UpdateConsentPortalInput {
  description?: string;
  identityProvider?: PortalIdentityProvider;
  roleArn?: string;
  loaded: Partial<Pick<ConsentPortal, 'description' | 'identityProvider' | 'roleArn'>>;
}
