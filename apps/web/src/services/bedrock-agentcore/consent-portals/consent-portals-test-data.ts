import { API } from '../identity-memory/identity-memory-test-data';
import { toolsApiPaths } from '../tools/tools-api';
import { consentPortalsApiPaths } from './consent-portals-api';
import type { ConsentPortal } from './consent-portals-types';

const API_BASE = '/api';
const ACCOUNT_ARN = 'arn:aws:bedrock-agentcore:us-east-1:000000000000';
const CREATED_AT = '2026-12-20T10:00:00.000Z';

export const PORTAL_ID = 'lc-portal-abcdefghij';
export const PORTAL_NAME = 'lc-portal';
export const PORTAL_URL = `https://127.0.0.1:9297/_aws/bedrock-agentcore-consent-portal/${PORTAL_ID}`;
export const GATEWAY_ID = 'lc-shop-abcdefghij';
export const GATEWAY_NAME = 'lc-shop';
export const OPEN_GATEWAY_NAME = 'lc-open';
export const CLIENT_NAME = 'lc-okta';
export const PROVIDER_ARN = `${ACCOUNT_ARN}:token-vault/default/oauth2credentialprovider/${CLIENT_NAME}`;
export const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-portal';

export const PORTALS_API = {
  portals: API_BASE + consentPortalsApiPaths.portals,
  portal: API_BASE + consentPortalsApiPaths.portal(PORTAL_ID),
};

export function createPortal(overrides: Partial<ConsentPortal> = {}): ConsentPortal {
  return {
    id: PORTAL_ID,
    arn: `${ACCOUNT_ARN}:consent-portal/${PORTAL_ID}`,
    name: PORTAL_NAME,
    description: 'Sign in',
    status: 'ACTIVE',
    statusReason: null,
    gatewayId: GATEWAY_ID,
    url: PORTAL_URL,
    identityProvider: {
      credentialProviderArn: PROVIDER_ARN,
      scopes: ['openid'],
      audience: 'shop',
    },
    roleArn: ROLE_ARN,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    ...overrides,
  };
}

/** What the fields of the form offer. */
export const FORM_ROUTES = {
  [API_BASE + toolsApiPaths.gateways]: {
    body: {
      gateways: [
        { id: GATEWAY_ID, name: GATEWAY_NAME, status: 'READY', authorizerType: 'CUSTOM_JWT' },
        {
          id: 'lc-open-abcdefghij',
          name: OPEN_GATEWAY_NAME,
          status: 'READY',
          authorizerType: 'NONE',
        },
      ],
    },
  },
  [API.oauthClients]: {
    body: { credentialProviders: [{ name: CLIENT_NAME, arn: PROVIDER_ARN, vendor: 'OktaOauth2' }] },
  },
  '/api/bedrock-agentcore/service-roles': {
    body: {
      roles: [
        {
          name: 'lc-portal',
          arn: ROLE_ARN,
          servicePrincipals: ['bedrock-agentcore.amazonaws.com'],
          createdAt: null,
        },
      ],
    },
  },
};
