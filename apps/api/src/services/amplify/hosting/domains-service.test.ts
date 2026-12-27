import {
  AmplifyClient,
  CreateDomainAssociationCommand,
  DeleteDomainAssociationCommand,
  GetAppCommand,
  GetDomainAssociationCommand,
  ListBranchesCommand,
  ListDomainAssociationsCommand,
  NotFoundException,
  UpdateAppCommand,
  UpdateDomainAssociationCommand,
  type CustomRule,
} from '@aws-sdk/client-amplify';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestApp } from '../amplify-test-utils.js';
import type { DomainDto } from './domains-service.js';
import { createHostingRoutes } from './routes.js';

const APP_ID = 'd1a2b3c4';
const DOMAIN = 'example.com';
const amplifyMock = mockClient(AmplifyClient);

interface Body {
  domain?: DomainDto;
  domains?: DomainDto[];
  error?: { code: string; message: string };
}

function call(path: string, method = 'GET', body?: unknown) {
  return callRoute<Body>(
    createTestApp(createHostingRoutes),
    `/apps/${APP_ID}${path}`,
    method,
    body,
  );
}

function givenRules(customRules: CustomRule[]) {
  amplifyMock.on(GetAppCommand).resolves({ app: { appId: APP_ID, customRules } as never });
}

const failedDomain = {
  domainName: DOMAIN,
  domainAssociationArn: `arn:aws:amplify:us-east-1:000000000000:apps/${APP_ID}/domains/${DOMAIN}`,
  domainStatus: 'FAILED',
  statusReason: 'We require additional verification to request a certificate.',
  enableAutoSubDomain: false,
  subDomains: [
    { subDomainSetting: { branchName: 'main' }, verified: false, dnsRecord: '* CNAME <pending>' },
    {
      subDomainSetting: { prefix: 'www', branchName: 'main' },
      verified: false,
      dnsRecord: 'www CNAME <pending>',
    },
  ],
  certificate: { type: 'AMPLIFY_MANAGED', certificateVerificationDNSRecord: '_x CNAME _y' },
};

beforeEach(() => {
  amplifyMock.reset();
  amplifyMock.on(ListBranchesCommand).resolves({ branches: [{ branchName: 'main' }] as never });
});

describe('Amplify custom domain routes', () => {
  it('should map a domain with its sub-domain URLs and the redirect each one has', async () => {
    // Arrange
    givenRules([
      { source: 'https://example.com', target: 'https://www.example.com', status: '302' },
      { source: '/<*>', target: '/index.html', status: '404-200' },
    ]);
    amplifyMock
      .on(GetDomainAssociationCommand)
      .resolves({ domainAssociation: failedDomain as never });

    // Act
    const { status, body } = await call(`/domains/${DOMAIN}`);

    // Assert
    expect(status).toBe(200);
    expect(body?.domain).toEqual({
      domainName: DOMAIN,
      domainAssociationArn: failedDomain.domainAssociationArn,
      domainStatus: 'FAILED',
      updateStatus: null,
      statusReason: failedDomain.statusReason,
      enableAutoSubDomain: false,
      subDomains: [
        {
          prefix: '',
          branchName: 'main',
          url: 'https://example.com',
          verified: false,
          dnsRecord: '* CNAME <pending>',
          redirectsTo: 'https://www.example.com',
        },
        {
          prefix: 'www',
          branchName: 'main',
          url: 'https://www.example.com',
          verified: false,
          dnsRecord: 'www CNAME <pending>',
          redirectsTo: null,
        },
      ],
      certificateType: 'AMPLIFY_MANAGED',
      certificateVerificationDnsRecord: '_x CNAME _y',
    });
  });

  it('should list every page of domains', async () => {
    // Arrange
    givenRules([]);
    amplifyMock
      .on(ListDomainAssociationsCommand)
      .resolvesOnce({ domainAssociations: [failedDomain as never], nextToken: 'next' })
      .resolvesOnce({ domainAssociations: [{ ...failedDomain, domainName: 'b.com' } as never] });

    // Act
    const { body } = await call('/domains');

    // Assert
    expect(body?.domains?.map((domain) => domain.domainName)).toEqual([DOMAIN, 'b.com']);
  });

  it('should create a domain and put the root redirect before the app rules', async () => {
    // Arrange
    const spaRule = { source: '/<*>', target: '/index.html', status: '404-200' };
    givenRules([spaRule]);
    amplifyMock.on(CreateDomainAssociationCommand).resolves({
      domainAssociation: { ...failedDomain, domainStatus: 'CREATING' } as never,
    });
    amplifyMock.on(UpdateAppCommand).resolves({});

    // Act
    const { status, body } = await call('/domains', 'POST', {
      domainName: DOMAIN,
      subDomains: [
        { prefix: '', branchName: 'main' },
        { prefix: 'www', branchName: 'main' },
      ],
      redirectRootToWww: true,
    });

    // Assert
    expect(status).toBe(201);
    expect(body?.domain?.domainStatus).toBe('CREATING');
    expect(amplifyMock.commandCalls(CreateDomainAssociationCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      domainName: DOMAIN,
      enableAutoSubDomain: false,
      subDomainSettings: [
        { prefix: '', branchName: 'main' },
        { prefix: 'www', branchName: 'main' },
      ],
    });
    expect(amplifyMock.commandCalls(UpdateAppCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      customRules: [
        { source: 'https://example.com', target: 'https://www.example.com', status: '302' },
        spaRule,
      ],
    });
  });

  it('should delete the new domain when its root redirect cannot be saved', async () => {
    // Arrange
    givenRules([]);
    amplifyMock.on(CreateDomainAssociationCommand).resolves({
      domainAssociation: failedDomain as never,
    });
    amplifyMock.on(UpdateAppCommand).rejects(new Error('Too many custom rules'));
    amplifyMock.on(DeleteDomainAssociationCommand).resolves({});

    // Act
    const { status } = await call('/domains', 'POST', {
      domainName: DOMAIN,
      subDomains: [{ prefix: 'www', branchName: 'main' }],
      redirectRootToWww: true,
    });

    // Assert
    expect(status).toBe(500);
    expect(amplifyMock.commandCalls(DeleteDomainAssociationCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      domainName: DOMAIN,
    });
  });

  it('should apply only the changed sub-domains to the current ones', async () => {
    // Arrange: "api" was added elsewhere, on a branch that is gone by now
    const setting = (prefix: string, branchName: string) => ({
      subDomainSetting: { prefix, branchName },
    });
    givenRules([]);
    amplifyMock.on(GetDomainAssociationCommand).resolves({
      domainAssociation: {
        ...failedDomain,
        subDomains: [setting('www', 'main'), setting('old', 'main'), setting('api', 'gone')],
      } as never,
    });
    amplifyMock.on(UpdateDomainAssociationCommand).resolves({});

    // Act
    const { status } = await call(`/domains/${DOMAIN}`, 'PUT', {
      subDomains: [
        { prefix: 'www', branchName: 'main' },
        { prefix: 'new', branchName: 'main' },
      ],
      loaded: {
        subDomains: [
          { prefix: 'www', branchName: 'main' },
          { prefix: 'old', branchName: 'main' },
        ],
      },
    });

    // Assert
    expect(status).toBe(200);
    expect(amplifyMock.commandCalls(UpdateDomainAssociationCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      domainName: DOMAIN,
      subDomainSettings: [
        { prefix: 'www', branchName: 'main' },
        { prefix: 'api', branchName: 'gone' },
        { prefix: 'new', branchName: 'main' },
      ],
    });
  });

  it.each([
    {
      name: 'another branch for a sub-domain that was removed elsewhere',
      stored: [{ prefix: 'blog', branchName: 'main' }],
      subDomains: [
        { prefix: 'www', branchName: 'dev' },
        { prefix: 'blog', branchName: 'main' },
      ],
    },
    {
      name: 'the removal of a sub-domain that got another branch elsewhere',
      stored: [
        { prefix: 'www', branchName: 'dev' },
        { prefix: 'blog', branchName: 'main' },
      ],
      subDomains: [{ prefix: 'blog', branchName: 'main' }],
    },
  ])('should refuse $name', async ({ stored, subDomains }) => {
    // Arrange
    givenRules([]);
    amplifyMock.on(ListBranchesCommand).resolves({
      branches: [{ branchName: 'main' }, { branchName: 'dev' }] as never,
    });
    amplifyMock.on(GetDomainAssociationCommand).resolves({
      domainAssociation: {
        ...failedDomain,
        subDomains: stored.map((subDomainSetting) => ({ subDomainSetting })),
      } as never,
    });

    // Act
    const { status } = await call(`/domains/${DOMAIN}`, 'PUT', {
      subDomains,
      loaded: {
        subDomains: [
          { prefix: 'www', branchName: 'main' },
          { prefix: 'blog', branchName: 'main' },
        ],
      },
    });

    // Assert
    expect(status).toBe(409);
    expect(amplifyMock.commandCalls(UpdateDomainAssociationCommand)).toHaveLength(0);
  });

  it('should refuse a sub-domain that got another branch here and elsewhere', async () => {
    // Arrange
    givenRules([]);
    amplifyMock.on(ListBranchesCommand).resolves({
      branches: [{ branchName: 'main' }, { branchName: 'dev' }] as never,
    });
    amplifyMock.on(GetDomainAssociationCommand).resolves({
      domainAssociation: {
        ...failedDomain,
        subDomains: [{ subDomainSetting: { prefix: 'www', branchName: 'main' } }],
      } as never,
    });

    // Act
    const { status, body } = await call(`/domains/${DOMAIN}`, 'PUT', {
      subDomains: [{ prefix: 'www', branchName: 'dev' }],
      loaded: { subDomains: [{ prefix: 'www', branchName: 'before' }] },
    });

    // Assert
    expect(status).toBe(409);
    expect(body?.error?.code).toBe('ChangedSinceOpened');
    expect(amplifyMock.commandCalls(UpdateDomainAssociationCommand)).toHaveLength(0);
  });

  it('should refuse a sub-domain for a branch that does not exist', async () => {
    const { status, body } = await call('/domains', 'POST', {
      domainName: DOMAIN,
      subDomains: [{ prefix: 'www', branchName: 'nope' }],
    });

    expect(status).toBe(400);
    expect(body?.error?.message).toBe('The branch nope does not exist.');
    expect(amplifyMock.commandCalls(CreateDomainAssociationCommand)).toHaveLength(0);
  });

  it('should refuse a repeated sub-domain and a domain name that is not valid', async () => {
    const repeated = await call('/domains', 'POST', {
      domainName: DOMAIN,
      subDomains: [
        { prefix: 'www', branchName: 'main' },
        { prefix: 'WWW', branchName: 'main' },
      ],
    });
    const invalid = await call('/domains', 'POST', {
      domainName: 'Not A Domain',
      subDomains: [{ prefix: '', branchName: 'main' }],
    });

    expect(repeated.status).toBe(400);
    expect(invalid.status).toBe(400);
  });

  it('should answer unsupported when the emulator cannot update a domain', async () => {
    // Arrange
    amplifyMock.on(UpdateDomainAssociationCommand).rejects(
      Object.assign(new Error('operation UpdateDomainAssociation is scaffolded'), {
        name: 'NotImplemented',
        $metadata: { httpStatusCode: 501 },
      }),
    );

    // Act
    const { status, body } = await call(`/domains/${DOMAIN}`, 'PUT', {
      subDomains: [{ prefix: 'www', branchName: 'main' }],
    });

    // Assert
    expect(status).toBe(501);
    expect(body?.error?.code).toBe('UNSUPPORTED');
  });

  it('should delete a domain', async () => {
    amplifyMock.on(DeleteDomainAssociationCommand).resolves({});

    const { status } = await call(`/domains/${DOMAIN}`, 'DELETE');

    expect(status).toBe(204);
    expect(amplifyMock.commandCalls(DeleteDomainAssociationCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      domainName: DOMAIN,
    });
  });

  it('should answer 404 for a domain the app does not have', async () => {
    givenRules([]);
    amplifyMock.on(GetDomainAssociationCommand).rejects(
      new NotFoundException({
        message: 'Domain missing.com not found.',
        $metadata: { httpStatusCode: 404 },
      }),
    );

    const { status } = await call('/domains/missing.com');

    expect(status).toBe(404);
  });
});
