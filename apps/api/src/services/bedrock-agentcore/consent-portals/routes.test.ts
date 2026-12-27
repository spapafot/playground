import {
  BedrockAgentCoreControlClient,
  CreateConsentPortalCommand,
  DeleteConsentPortalCommand,
  GetConsentPortalCommand,
  type GetConsentPortalResponse,
  GetGatewayCommand,
  ListConsentPortalsCommand,
  ResourceNotFoundException,
  UpdateConsentPortalCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestAgentCoreContext, withApiErrors } from '../agentcore-test-context.js';
import { createConsentPortalsRoutes } from './routes.js';

const controlMock = mockClient(BedrockAgentCoreControlClient);
const routes = withApiErrors(createConsentPortalsRoutes(createTestAgentCoreContext()));

const ARN = 'arn:aws:bedrock-agentcore:us-east-1:000000000000';
const PORTAL_ID = 'lc-portal-abcdefghij';
const PORTALS = '/consent-portals';
const PORTAL = `${PORTALS}/${PORTAL_ID}`;
const GATEWAY_ID = 'lc-shop-abcdefghij';
const PROVIDER_ARN = `${ARN}:token-vault/default/oauth2credentialprovider/lc-okta`;
const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-portal';
const URL = `https://127.0.0.1:9297/_aws/bedrock-agentcore-consent-portal/${PORTAL_ID}`;
const CREATED_AT = new Date('2026-12-20T10:00:00Z');

const STORED: GetConsentPortalResponse = {
  consentPortalId: PORTAL_ID,
  consentPortalArn: `${ARN}:consent-portal/${PORTAL_ID}`,
  name: 'lc-portal',
  description: 'Sign in',
  status: 'ACTIVE',
  sources: [{ identifier: `${ARN}:gateway/${GATEWAY_ID}`, type: 'agentcore-gateway' }],
  idpConfig: { credentialProviderArn: PROVIDER_ARN, scopes: ['openid'], audience: 'shop' },
  executionRoleArn: ROLE_ARN,
  portalUrl: URL,
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT,
};

const identityProvider = {
  credentialProviderArn: PROVIDER_ARN,
  scopes: ['openid'],
  audience: 'shop',
};
const newPortal = { name: 'lc-portal', gatewayId: GATEWAY_ID, identityProvider, roleArn: ROLE_ARN };

beforeEach(() => {
  controlMock.reset();
  controlMock.on(GetGatewayCommand).resolves({ gatewayId: GATEWAY_ID });
  controlMock.on(GetConsentPortalCommand).resolves(STORED);
  controlMock.on(CreateConsentPortalCommand).resolves(STORED);
  controlMock.on(UpdateConsentPortalCommand).resolves(STORED);
});

function updated() {
  return controlMock.commandCalls(UpdateConsentPortalCommand)[0]?.args[0].input;
}

describe('AgentCore consent portal routes', () => {
  it('should list the portals of every page', async () => {
    controlMock
      .on(ListConsentPortalsCommand)
      .resolvesOnce({ consentPortals: [STORED], nextToken: 'more' })
      .resolves({ consentPortals: [{ ...STORED, consentPortalId: 'other-abcdefghij' }] });
    const { body } = await callRoute(routes, PORTALS);
    expect(body).toMatchObject({
      consentPortals: [
        { id: PORTAL_ID, name: 'lc-portal', status: 'ACTIVE', gatewayId: GATEWAY_ID, url: URL },
        { id: 'other-abcdefghij' },
      ],
    });
  });

  it('should answer empty texts as missing ones', async () => {
    const idpConfig = { credentialProviderArn: PROVIDER_ARN, scopes: ['openid'], audience: '' };
    controlMock.on(GetConsentPortalCommand).resolves({ ...STORED, description: '', idpConfig });
    expect((await callRoute(routes, PORTAL)).body).toMatchObject({
      consentPortal: {
        description: null,
        statusReason: null,
        identityProvider: { ...identityProvider, audience: null },
        roleArn: ROLE_ARN,
      },
    });
  });

  it('should create a portal for a gateway', async () => {
    const { status, body } = await callRoute(routes, PORTALS, 'POST', {
      ...newPortal,
      identityProvider: { ...identityProvider, audience: null },
    });
    expect(status, JSON.stringify(body)).toBe(201);
    expect(body).toMatchObject({ consentPortal: { id: PORTAL_ID } });
    expect(controlMock.commandCalls(CreateConsentPortalCommand)[0]?.args[0].input).toEqual({
      name: 'lc-portal',
      description: undefined,
      sources: [{ identifier: GATEWAY_ID, type: 'agentcore-gateway' }],
      idpConfig: { credentialProviderArn: PROVIDER_ARN, scopes: ['openid'], audience: undefined },
      executionRoleArn: ROLE_ARN,
    });
  });

  it('should create nothing for a gateway that is gone', async () => {
    controlMock.on(GetGatewayCommand).rejects(
      new ResourceNotFoundException({
        message: 'No gateway.',
        $metadata: { httpStatusCode: 404 },
      }),
    );
    expect((await callRoute(routes, PORTALS, 'POST', newPortal)).status).toBe(404);
    expect(controlMock.commandCalls(CreateConsentPortalCommand)).toHaveLength(0);
  });

  it.each([
    ['a name with a dot', { name: 'lc.portal' }],
    ['no scopes', { identityProvider: { ...identityProvider, scopes: [] } }],
    ['a scope with a space', { identityProvider: { ...identityProvider, scopes: ['open id'] } }],
    [
      'an ARN with a space',
      {
        identityProvider: {
          ...identityProvider,
          credentialProviderArn: `${identityProvider.credentialProviderArn} two`,
        },
      },
    ],
    ['an API key', { identityProvider: { ...identityProvider, credentialProviderArn: ROLE_ARN } }],
  ])('should refuse %s', async (_case, changes) => {
    const { status } = await callRoute(routes, PORTALS, 'POST', { ...newPortal, ...changes });
    expect(status).toBe(400);
    expect(controlMock.commandCalls(CreateConsentPortalCommand)).toHaveLength(0);
  });

  it('should send only the changed settings, and an empty text for a removed description', async () => {
    const { status } = await callRoute(routes, PORTAL, 'PATCH', {
      description: '',
      loaded: { description: 'Sign in' },
    });
    expect(status).toBe(200);
    expect(updated()).toEqual({ consentPortalIdentifier: PORTAL_ID, description: '' });
  });

  it('should replace the identity provider as a whole', async () => {
    await callRoute(routes, PORTAL, 'PATCH', {
      identityProvider: { ...identityProvider, scopes: ['openid', 'email'], audience: null },
      loaded: { identityProvider },
    });
    expect(updated()?.idpConfig).toEqual({
      credentialProviderArn: PROVIDER_ARN,
      scopes: ['openid', 'email'],
      audience: undefined,
    });
  });

  it.each([
    ['description', { description: 'Mine', loaded: { description: null } }],
    [
      'identity provider',
      { identityProvider, loaded: { identityProvider: { ...identityProvider, scopes: ['a'] } } },
    ],
    ['service role', { roleArn: ROLE_ARN, loaded: { roleArn: `${ROLE_ARN}-older` } }],
  ])('should refuse a %s that changed since the page was opened', async (_setting, body) => {
    const response = await callRoute(routes, PORTAL, 'PATCH', body);
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
    expect(controlMock.commandCalls(UpdateConsentPortalCommand)).toHaveLength(0);
  });

  it('should delete a portal', async () => {
    controlMock.on(DeleteConsentPortalCommand).resolves({});
    expect((await callRoute(routes, PORTAL, 'DELETE')).status).toBe(204);
    expect(controlMock.commandCalls(DeleteConsentPortalCommand)[0]?.args[0].input).toEqual({
      consentPortalIdentifier: PORTAL_ID,
    });
  });
});
