import {
  CognitoIdentityProviderClient,
  CreateTermsCommand,
  DescribeManagedLoginBrandingByClientCommand,
  DescribeTermsCommand,
  DescribeUserPoolCommand,
  DescribeUserPoolDomainCommand,
  GetUICustomizationCommand,
  ListTermsCommand,
  ListUserPoolClientsCommand,
  ResourceNotFoundException,
  SetUICustomizationCommand,
  UpdateUserPoolDomainCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createTerms,
  getPoolDomain,
  getUiCustomization,
  listStyles,
  listTerms,
  setUiCustomization,
  updatePoolDomain,
} from './branding-service.js';

const POOL_ID = 'us-east-1_abc123';
const PREFIX = 'lc-cog-apps-domain';
const CREATED = new Date('2026-11-20T10:00:00.000Z');
const TERMS_ID = '1b9655a0-8617-4b13-9d5e-265548fc8835';

const cognitoMock = mockClient(CognitoIdentityProviderClient);
const client = new CognitoIdentityProviderClient({ region: 'us-east-1' });

function notFound(message: string): ResourceNotFoundException {
  return new ResourceNotFoundException({ message, $metadata: { httpStatusCode: 400 } });
}

beforeEach(() => {
  cognitoMock.reset();
});

describe('getPoolDomain', () => {
  it('should answer null for a pool without a domain', async () => {
    cognitoMock.on(DescribeUserPoolCommand).resolves({ UserPool: { Id: POOL_ID } });

    expect(await getPoolDomain(client, POOL_ID)).toBeNull();
    expect(cognitoMock.commandCalls(DescribeUserPoolDomainCommand)).toHaveLength(0);
  });

  it('should answer the prefix and the managed login version', async () => {
    cognitoMock.on(DescribeUserPoolCommand).resolves({ UserPool: { Id: POOL_ID, Domain: PREFIX } });
    cognitoMock.on(DescribeUserPoolDomainCommand).resolves({
      DomainDescription: { Domain: PREFIX, Status: 'ACTIVE', ManagedLoginVersion: 2 },
    });

    expect(await getPoolDomain(client, POOL_ID)).toEqual({
      prefix: PREFIX,
      managedLoginVersion: 2,
      status: 'ACTIVE',
    });
  });

  it('should read a domain without a version as the classic hosted UI', async () => {
    cognitoMock.on(DescribeUserPoolCommand).resolves({ UserPool: { Id: POOL_ID, Domain: PREFIX } });
    cognitoMock
      .on(DescribeUserPoolDomainCommand)
      .resolves({ DomainDescription: { Domain: PREFIX } });

    expect((await getPoolDomain(client, POOL_ID))?.managedLoginVersion).toBe(1);
  });
});

describe('setUiCustomization', () => {
  beforeEach(() => {
    cognitoMock
      .on(GetUICustomizationCommand)
      .resolves({ UICustomization: { CSS: '.banner { color: red; }', CSSVersion: '2' } });
    cognitoMock
      .on(SetUICustomizationCommand)
      .resolves({ UICustomization: { CSS: '.banner { color: blue; }', CSSVersion: '3' } });
  });

  it('should save the CSS without touching the logo', async () => {
    await setUiCustomization(client, POOL_ID, 'new', '.banner { color: red; }');

    expect(cognitoMock.commandCalls(SetUICustomizationCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      ClientId: 'ALL',
      CSS: 'new',
    });
  });

  it('should refuse a save from an older state', async () => {
    await expect(setUiCustomization(client, POOL_ID, 'new', 'older')).rejects.toMatchObject({
      name: 'ChangedSinceOpened',
      $metadata: { httpStatusCode: 409 },
    });
    expect(cognitoMock.commandCalls(SetUICustomizationCommand)).toHaveLength(0);
  });
});

describe('updatePoolDomain', () => {
  it('should refuse a pool without a domain as not found', async () => {
    cognitoMock.on(DescribeUserPoolCommand).resolves({ UserPool: { Id: POOL_ID } });

    await expect(updatePoolDomain(client, POOL_ID, 2)).rejects.toBeInstanceOf(
      ResourceNotFoundException,
    );
    expect(cognitoMock.commandCalls(UpdateUserPoolDomainCommand)).toHaveLength(0);
  });
});

describe('listStyles', () => {
  it('should list the clients that have a style and skip the others', async () => {
    cognitoMock.on(ListUserPoolClientsCommand).resolves({
      UserPoolClients: [
        { ClientId: 'styled', ClientName: 'web' },
        { ClientId: 'plain', ClientName: 'spa' },
      ],
    });
    cognitoMock
      .on(DescribeManagedLoginBrandingByClientCommand, { ClientId: 'styled' })
      .resolves({
        ManagedLoginBranding: {
          ManagedLoginBrandingId: 'style-1',
          UseCognitoProvidedValues: true,
          CreationDate: CREATED,
          LastModifiedDate: CREATED,
        },
      })
      .on(DescribeManagedLoginBrandingByClientCommand, { ClientId: 'plain' })
      .rejects(notFound('ManagedLoginBranding for client plain does not exist.'));

    const styles = await listStyles(client, POOL_ID);

    expect(styles).toEqual([
      {
        managedLoginBrandingId: 'style-1',
        clientId: 'styled',
        clientName: 'web',
        useCognitoProvidedValues: true,
        creationDate: CREATED.toISOString(),
        lastModifiedDate: CREATED.toISOString(),
      },
    ]);
  });

  it('should pass on other errors', async () => {
    cognitoMock
      .on(ListUserPoolClientsCommand)
      .resolves({ UserPoolClients: [{ ClientId: 'a', ClientName: 'web' }] });
    cognitoMock.on(DescribeManagedLoginBrandingByClientCommand).rejects(new Error('boom'));

    await expect(listStyles(client, POOL_ID)).rejects.toThrow('boom');
  });
});

describe('listTerms', () => {
  it('should describe each document and name its app client', async () => {
    cognitoMock.on(ListTermsCommand).resolves({
      Terms: [
        {
          TermsId: TERMS_ID,
          TermsName: 'terms-of-use',
          Enforcement: 'NONE',
          CreationDate: CREATED,
          LastModifiedDate: CREATED,
        },
      ],
    });
    cognitoMock
      .on(ListUserPoolClientsCommand)
      .resolves({ UserPoolClients: [{ ClientId: 'web', ClientName: 'my web app' }] });
    cognitoMock.on(DescribeTermsCommand).resolves({
      Terms: {
        TermsId: TERMS_ID,
        UserPoolId: POOL_ID,
        ClientId: 'web',
        TermsName: 'terms-of-use',
        TermsSource: 'LINK',
        Enforcement: 'NONE',
        Links: { 'cognito:default': 'https://example.com/terms' },
        CreationDate: CREATED,
        LastModifiedDate: CREATED,
      },
    });

    const terms = await listTerms(client, POOL_ID);

    expect(terms).toEqual([
      {
        termsId: TERMS_ID,
        clientId: 'web',
        clientName: 'my web app',
        termsName: 'terms-of-use',
        termsSource: 'LINK',
        enforcement: 'NONE',
        links: { 'cognito:default': 'https://example.com/terms' },
        creationDate: CREATED.toISOString(),
        lastModifiedDate: CREATED.toISOString(),
      },
    ]);
  });
});

describe('createTerms', () => {
  it('should create a link document without enforcement in the default language', async () => {
    cognitoMock.on(CreateTermsCommand).resolves({
      Terms: {
        TermsId: TERMS_ID,
        UserPoolId: POOL_ID,
        ClientId: 'web',
        TermsName: 'privacy-policy',
        TermsSource: 'LINK',
        Enforcement: 'NONE',
        Links: { 'cognito:default': 'https://example.com/privacy' },
        CreationDate: CREATED,
        LastModifiedDate: CREATED,
      },
    });

    await createTerms(client, POOL_ID, {
      clientId: 'web',
      termsName: 'privacy-policy',
      link: 'https://example.com/privacy',
    });

    expect(cognitoMock.commandCalls(CreateTermsCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      ClientId: 'web',
      TermsName: 'privacy-policy',
      TermsSource: 'LINK',
      Enforcement: 'NONE',
      Links: { 'cognito:default': 'https://example.com/privacy' },
    });
  });
});

describe('getUiCustomization', () => {
  it('should report that a pool without a domain needs one', async () => {
    const refusal = Object.assign(
      new Error('There has to be an existing domain associated with this user pool.'),
      { name: 'InvalidParameterException' },
    );
    cognitoMock.on(GetUICustomizationCommand).rejects(refusal);

    const customization = await getUiCustomization(client, POOL_ID);

    expect(customization).toEqual({
      css: '',
      hasLogo: false,
      lastModifiedDate: null,
      requiresDomain: true,
    });
  });

  it('should answer an empty CSS for a pool without customization', async () => {
    cognitoMock.on(GetUICustomizationCommand).resolves({ UICustomization: {} });

    expect(await getUiCustomization(client, POOL_ID)).toEqual({
      css: '',
      hasLogo: false,
      lastModifiedDate: null,
      requiresDomain: false,
    });
    expect(cognitoMock.commandCalls(GetUICustomizationCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      ClientId: 'ALL',
    });
  });
});
