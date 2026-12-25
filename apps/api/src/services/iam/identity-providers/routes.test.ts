import {
  AddClientIDToOpenIDConnectProviderCommand,
  CreateOpenIDConnectProviderCommand,
  CreateSAMLProviderCommand,
  DeleteOpenIDConnectProviderCommand,
  DeleteSAMLProviderCommand,
  GetOpenIDConnectProviderCommand,
  GetSAMLProviderCommand,
  IAMClient,
  ListOpenIDConnectProvidersCommand,
  ListSAMLProvidersCommand,
  TagOpenIDConnectProviderCommand,
  UntagOpenIDConnectProviderCommand,
  UpdateOpenIDConnectProviderThumbprintCommand,
  UpdateSAMLProviderCommand,
} from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestIamContext, iamError, withApiErrors } from '../iam-test-context.js';
import { createIdentityProviderRoutes } from './routes.js';

const iamMock = mockClient(IAMClient);
const SAML_ARN = 'arn:aws:iam::000000000000:saml-provider/corp-idp';
const OIDC_ARN = 'arn:aws:iam::000000000000:oidc-provider/token.example.com/auth';
const CREATED = new Date('2026-12-01T10:00:00Z');
const METADATA = `<EntityDescriptor>${'x'.repeat(1000)}</EntityDescriptor>`;
const THUMBPRINT = 'a'.repeat(40);
const RSA_KEY_BITS = 2048;
const TEST_CERTIFICATE = readFileSync(
  new URL('../user-credentials/fixtures/test-certificate.pem', import.meta.url),
  'utf8',
);

function routes() {
  return withApiErrors(createIdentityProviderRoutes(createTestIamContext()));
}

function providerPath(arn: string, suffix = ''): string {
  return `/identity-providers/${encodeURIComponent(arn)}${suffix}`;
}

beforeEach(() => {
  iamMock.reset();
});

describe('IAM identity provider routes', () => {
  it('should list SAML and OIDC providers together by name', async () => {
    iamMock
      .on(ListSAMLProvidersCommand)
      .resolves({ SAMLProviderList: [{ Arn: SAML_ARN, CreateDate: CREATED }] });
    iamMock
      .on(ListOpenIDConnectProvidersCommand)
      .resolves({ OpenIDConnectProviderList: [{ Arn: OIDC_ARN }] });
    iamMock
      .on(GetOpenIDConnectProviderCommand)
      .resolves({ Url: 'token.example.com/auth', CreateDate: CREATED });

    const response = await callRoute(routes(), '/identity-providers');

    expect(response.body).toEqual({
      identityProviders: [
        { arn: SAML_ARN, name: 'corp-idp', type: 'SAML', createDate: CREATED.toISOString() },
        {
          arn: OIDC_ARN,
          name: 'token.example.com/auth',
          type: 'OIDC',
          createDate: CREATED.toISOString(),
        },
      ],
    });
  });

  it('should read a SAML provider with its metadata, keys and tags', async () => {
    iamMock.on(GetSAMLProviderCommand).resolves({
      CreateDate: CREATED,
      ValidUntil: CREATED,
      SAMLMetadataDocument: METADATA,
      AssertionEncryptionMode: 'Allowed',
      PrivateKeyList: [{ KeyId: 'KEY1', Timestamp: CREATED }],
      Tags: [{ Key: 'team', Value: 'a' }],
    });

    const response = await callRoute(routes(), providerPath(SAML_ARN));

    expect(response.body).toEqual({
      identityProvider: {
        arn: SAML_ARN,
        name: 'corp-idp',
        type: 'SAML',
        createDate: CREATED.toISOString(),
        validUntil: CREATED.toISOString(),
        metadataDocument: METADATA,
        assertionEncryptionMode: 'Allowed',
        privateKeys: [{ keyId: 'KEY1', timestamp: CREATED.toISOString() }],
        tags: { team: 'a' },
      },
    });
  });

  it('should answer 404 for a provider IAM does not know', async () => {
    iamMock
      .on(GetOpenIDConnectProviderCommand)
      .rejects(iamError('NoSuchEntityException', 404, 'Provider not found.'));

    const response = await callRoute(routes(), providerPath(OIDC_ARN));

    expect(response.status).toBe(404);
  });

  it('should create a SAML provider with tags', async () => {
    iamMock.on(CreateSAMLProviderCommand).resolves({ SAMLProviderArn: SAML_ARN });

    const response = await callRoute(routes(), '/identity-providers/saml', 'POST', {
      name: 'corp-idp',
      metadataDocument: METADATA,
      tags: { team: 'a' },
    });

    expect(response).toEqual({ status: 201, body: { arn: SAML_ARN } });
    expect(iamMock.commandCalls(CreateSAMLProviderCommand)[0]?.args[0].input).toEqual({
      Name: 'corp-idp',
      SAMLMetadataDocument: METADATA,
      Tags: [{ Key: 'team', Value: 'a' }],
    });
  });

  it('should refuse a metadata document shorter than IAM accepts', async () => {
    const response = await callRoute(routes(), '/identity-providers/saml', 'POST', {
      name: 'corp-idp',
      metadataDocument: '<EntityDescriptor/>',
    });

    expect(response.status).toBe(400);
    expect(iamMock.commandCalls(CreateSAMLProviderCommand)).toHaveLength(0);
  });

  it('should create an OIDC provider and leave the thumbprint to IAM', async () => {
    iamMock.on(CreateOpenIDConnectProviderCommand).resolves({ OpenIDConnectProviderArn: OIDC_ARN });

    const response = await callRoute(routes(), '/identity-providers/oidc', 'POST', {
      url: 'https://token.example.com/auth',
      audiences: ['my-app'],
    });

    expect(response).toEqual({ status: 201, body: { arn: OIDC_ARN } });
    expect(iamMock.commandCalls(CreateOpenIDConnectProviderCommand)[0]?.args[0].input).toEqual({
      Url: 'https://token.example.com/auth',
      ClientIDList: ['my-app'],
      ThumbprintList: undefined,
      Tags: undefined,
    });
  });

  it.each([
    ['an http URL', { url: 'http://token.example.com', audiences: ['a'] }],
    ['no audience', { url: 'https://token.example.com', audiences: [] }],
    ['a short thumbprint', { url: 'https://t.example.com', audiences: ['a'], thumbprints: ['ab'] }],
  ])('should refuse an OIDC provider with %s', async (_label, body) => {
    const response = await callRoute(routes(), '/identity-providers/oidc', 'POST', body);

    expect(response.status).toBe(400);
  });

  it('should replace the SAML metadata and change the encryption settings', async () => {
    iamMock.on(UpdateSAMLProviderCommand).resolves({});

    await callRoute(routes(), providerPath(SAML_ARN, '/metadata'), 'PUT', {
      metadataDocument: METADATA,
    });
    await callRoute(routes(), providerPath(SAML_ARN, '/encryption'), 'PATCH', {
      assertionEncryptionMode: 'Required',
    });

    const inputs = iamMock
      .commandCalls(UpdateSAMLProviderCommand)
      .map((call) => call.args[0].input);
    expect(inputs).toEqual([
      { SAMLProviderArn: SAML_ARN, SAMLMetadataDocument: METADATA },
      {
        SAMLProviderArn: SAML_ARN,
        AssertionEncryptionMode: 'Required',
        AddPrivateKey: undefined,
        RemovePrivateKey: undefined,
      },
    ]);
  });

  it('should send the private key as Node re-exports it', async () => {
    // Arrange
    iamMock.on(UpdateSAMLProviderCommand).resolves({});
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: RSA_KEY_BITS });
    const pkcs1 = privateKey.export({ type: 'pkcs1', format: 'pem' }).toString();

    // Act
    const response = await callRoute(routes(), providerPath(SAML_ARN, '/encryption'), 'PATCH', {
      addPrivateKey: `\n${pkcs1}\n`,
    });

    // Assert
    expect(response.status).toBe(204);
    expect(iamMock.commandCalls(UpdateSAMLProviderCommand)[0]?.args[0].input.AddPrivateKey).toBe(
      privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    );
  });

  it('should refuse a certificate as a SAML private key without asking IAM', async () => {
    // Act
    const response = await callRoute(routes(), providerPath(SAML_ARN, '/encryption'), 'PATCH', {
      addPrivateKey: TEST_CERTIFICATE,
    });

    // Assert
    expect(response.status).toBe(400);
    expect(iamMock.commandCalls(UpdateSAMLProviderCommand)).toHaveLength(0);
  });

  it('should add an audience and replace the thumbprints of an OIDC provider', async () => {
    iamMock.on(AddClientIDToOpenIDConnectProviderCommand).resolves({});
    iamMock.on(UpdateOpenIDConnectProviderThumbprintCommand).resolves({});

    await callRoute(routes(), providerPath(OIDC_ARN, '/audiences'), 'POST', { audience: 'app-2' });
    await callRoute(routes(), providerPath(OIDC_ARN, '/thumbprints'), 'PUT', {
      thumbprints: [THUMBPRINT],
    });

    expect(
      iamMock.commandCalls(AddClientIDToOpenIDConnectProviderCommand)[0]?.args[0].input,
    ).toEqual({ OpenIDConnectProviderArn: OIDC_ARN, ClientID: 'app-2' });
    expect(
      iamMock.commandCalls(UpdateOpenIDConnectProviderThumbprintCommand)[0]?.args[0].input,
    ).toEqual({ OpenIDConnectProviderArn: OIDC_ARN, ThumbprintList: [THUMBPRINT] });
  });

  it('should keep a thumbprint that was added since the dialog was opened', async () => {
    // Arrange
    const [kept, removed, elsewhere, added] = ['a', 'b', 'c', 'd'].map((c) => c.repeat(40));
    iamMock.on(GetOpenIDConnectProviderCommand).resolves({
      Url: 'token.example.com/auth',
      ThumbprintList: [kept!, removed!, elsewhere!],
    });
    iamMock.on(UpdateOpenIDConnectProviderThumbprintCommand).resolves({});

    // Act
    const response = await callRoute(routes(), providerPath(OIDC_ARN, '/thumbprints'), 'PUT', {
      thumbprints: [kept, added],
      loaded: [kept, removed],
    });

    // Assert
    expect(response.status).toBe(204);
    expect(
      iamMock.commandCalls(UpdateOpenIDConnectProviderThumbprintCommand)[0]?.args[0].input
        .ThumbprintList,
    ).toEqual([kept, elsewhere, added]);
  });

  it('should refuse to remove the last thumbprint when the other was removed elsewhere', async () => {
    // Arrange
    const [mine, elsewhere] = ['a', 'b'].map((c) => c.repeat(40));
    iamMock
      .on(GetOpenIDConnectProviderCommand)
      .resolves({ Url: 'token.example.com/auth', ThumbprintList: [mine!] });

    // Act
    const response = await callRoute(routes(), providerPath(OIDC_ARN, '/thumbprints'), 'PUT', {
      thumbprints: [elsewhere],
      loaded: [mine, elsewhere],
    });

    // Assert
    expect(response.status).toBe(409);
    expect(iamMock.commandCalls(UpdateOpenIDConnectProviderThumbprintCommand)).toHaveLength(0);
  });

  it('should tag and untag only the keys that changed', async () => {
    iamMock.on(GetOpenIDConnectProviderCommand).resolves({
      Url: 'token.example.com/auth',
      Tags: [
        { Key: 'keep', Value: '1' },
        { Key: 'drop', Value: '2' },
      ],
    });
    iamMock.on(TagOpenIDConnectProviderCommand).resolves({});
    iamMock.on(UntagOpenIDConnectProviderCommand).resolves({});

    await callRoute(routes(), providerPath(OIDC_ARN, '/tags'), 'PUT', {
      tags: { keep: '1', added: '3' },
    });

    expect(iamMock.commandCalls(UntagOpenIDConnectProviderCommand)[0]?.args[0].input).toEqual({
      OpenIDConnectProviderArn: OIDC_ARN,
      TagKeys: ['drop'],
    });
    expect(iamMock.commandCalls(TagOpenIDConnectProviderCommand)[0]?.args[0].input).toEqual({
      OpenIDConnectProviderArn: OIDC_ARN,
      Tags: [{ Key: 'added', Value: '3' }],
    });
  });

  it('should delete each provider type with its own operation', async () => {
    iamMock.on(DeleteSAMLProviderCommand).resolves({});
    iamMock.on(DeleteOpenIDConnectProviderCommand).resolves({});

    await callRoute(routes(), providerPath(SAML_ARN), 'DELETE');
    await callRoute(routes(), providerPath(OIDC_ARN), 'DELETE');

    expect(iamMock.commandCalls(DeleteSAMLProviderCommand)).toHaveLength(1);
    expect(iamMock.commandCalls(DeleteOpenIDConnectProviderCommand)).toHaveLength(1);
  });
});
