import {
  CheckSubdomainAvailabilityCommand,
  CreateSubdomainCommand,
  DeleteSubdomainCommand,
  GetDistributionsCommand,
  GetSubdomainsCommand,
  LightsailClient,
  type Subdomain,
  UpdateSubdomainAssociationCommand,
} from '@aws-sdk/client-lightsail';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  callRoute,
  createTestLightsailContext,
  lightsailError,
  withApiErrors,
} from '../lightsail-test-context.js';
import { createWebAddressesRoutes } from './routes.js';

const lightsailMock = mockClient(LightsailClient);
const ARN_PREFIX = 'arn:aws:lightsail:us-east-1:000000000000:Distribution';
const CDN = { arn: `${ARN_PREFIX}/823b54c5`, name: 'cdn' };
const OTHER_CDN = { arn: `${ARN_PREFIX}/f12a06d6`, name: 'other-cdn' };
const CREATED_AT = new Date('2026-12-27T08:34:12.594Z');

const CHILD: Subdomain = {
  subdomainName: 'blog.mysite',
  fqdn: 'blog.mysite.amazonlightsail.com',
  depth: 2,
  state: 'UNATTACHED',
  createdAt: CREATED_AT,
  parentFqdn: 'mysite.amazonlightsail.com',
};
const PARENT: Subdomain = {
  subdomainName: 'mysite',
  fqdn: 'mysite.amazonlightsail.com',
  depth: 1,
  state: 'ATTACHED',
  attachedResource: { ...CDN, attachedAt: CREATED_AT },
  createdAt: CREATED_AT,
  children: [CHILD],
};

function routes() {
  return withApiErrors(createWebAddressesRoutes(createTestLightsailContext()));
}

const sentAssociations = () =>
  lightsailMock.commandCalls(UpdateSubdomainAssociationCommand).map((call) => call.args[0].input);

beforeEach(() => {
  lightsailMock.reset();
  lightsailMock.on(GetSubdomainsCommand).resolves({ subdomains: [PARENT] });
  lightsailMock.on(UpdateSubdomainAssociationCommand).resolves({});
  lightsailMock.on(GetDistributionsCommand).resolves({ distributions: [OTHER_CDN] });
});

describe('web address routes', () => {
  it('should list each web address followed by its children, from every page', async () => {
    // Arrange
    lightsailMock
      .on(GetSubdomainsCommand)
      .resolvesOnce({ subdomains: [PARENT], nextPageToken: 'shop' })
      .resolvesOnce({ subdomains: [{ subdomainName: 'shop', state: 'IMPLICIT' }] });

    // Act
    const { status, body } = await callRoute(routes(), '/web-addresses');

    // Assert
    expect(status).toBe(200);
    expect(body).toEqual({
      webAddresses: [
        {
          name: 'mysite',
          webAddress: 'mysite.amazonlightsail.com',
          parentName: null,
          state: 'ATTACHED',
          createdAt: '2026-12-27T08:34:12.594Z',
          attachedResource: CDN,
          attachingResource: null,
        },
        expect.objectContaining({
          name: 'blog.mysite',
          parentName: 'mysite',
          attachedResource: null,
        }),
        expect.objectContaining({
          name: 'shop',
          webAddress: 'shop.amazonlightsail.com',
          state: 'IMPLICIT',
          createdAt: null,
        }),
      ],
    });
  });

  it('should check a name without reserving it', async () => {
    // Arrange
    lightsailMock.on(CheckSubdomainAvailabilityCommand).resolves({ available: true });

    // Act
    const { body } = await callRoute(routes(), '/web-addresses/blog.shop/availability');

    // Assert
    expect(body).toEqual({ availability: { name: 'blog.shop', isAvailable: true } });
    expect(lightsailMock.commandCalls(CheckSubdomainAvailabilityCommand)[0]?.args[0].input).toEqual(
      { subdomainName: 'blog.shop' },
    );
  });

  it.each(['A', 'a_b', '-a', 'a-', 'xn--abc', 'a.xn--b', 'a.b.c', 'a..b', 'a'.repeat(40)])(
    'should refuse the name "%s"',
    async (name) => {
      // Act
      const { status } = await callRoute(routes(), '/web-addresses', 'POST', { name });

      // Assert
      expect(status).toBe(400);
      expect(lightsailMock.commandCalls(CreateSubdomainCommand)).toHaveLength(0);
    },
  );

  it.each(['a', '1a', 'my-site', 'blog.mysite', 'a'.repeat(39)])(
    'should create the web address "%s"',
    async (name) => {
      // Arrange
      lightsailMock
        .on(CreateSubdomainCommand)
        .resolves({ subdomain: { subdomainName: name, state: 'CREATING' } });

      // Act
      const { status, body } = await callRoute(routes(), '/web-addresses', 'POST', { name });

      // Assert
      expect(status).toBe(201);
      expect(body).toMatchObject({ webAddress: { name, state: 'CREATING' } });
    },
  );

  it('should not create a child when its parent is gone', async () => {
    // Arrange
    const message = 'The Subdomain does not exist: mysite';
    lightsailMock
      .on(GetSubdomainsCommand, { subdomainName: 'mysite' })
      .rejects(lightsailError('NotFoundException', message));

    // Act
    const { status, body } = await callRoute(routes(), '/web-addresses', 'POST', {
      name: 'blog.mysite',
      needsParent: true,
    });

    // Assert
    expect(status).toBe(404);
    expect(body).toMatchObject({ error: { message } });
    expect(lightsailMock.commandCalls(CreateSubdomainCommand)).toHaveLength(0);
  });

  it('should delete one web address', async () => {
    // Arrange
    lightsailMock.on(DeleteSubdomainCommand).resolves({});

    // Act
    const { status } = await callRoute(routes(), '/web-addresses/mysite', 'DELETE');

    // Assert
    expect(status).toBe(204);
    expect(lightsailMock.commandCalls(DeleteSubdomainCommand)[0]?.args[0].input).toEqual({
      subdomainName: 'mysite',
    });
  });

  it('should attach a web address to a distribution', async () => {
    // Act
    const { status } = await callRoute(routes(), '/web-addresses/blog.mysite/attach', 'POST', {
      distributionName: OTHER_CDN.name,
    });

    // Assert
    expect(status).toBe(204);
    expect(sentAssociations()).toEqual([
      { subdomainName: 'blog.mysite', action: 'ASSOCIATE', targetResourceArn: OTHER_CDN.arn },
    ]);
  });

  it('should transfer a web address that is still attached to the resource of the page', async () => {
    // Act
    const { status } = await callRoute(routes(), '/web-addresses/mysite/transfer', 'POST', {
      distributionName: OTHER_CDN.name,
      loaded: { resourceArn: CDN.arn },
    });

    // Assert
    expect(status).toBe(204);
    expect(sentAssociations()).toEqual([
      { subdomainName: 'mysite', action: 'TRANSFER', targetResourceArn: OTHER_CDN.arn },
    ]);
  });

  it.each(['transfer', 'detach'])(
    'should refuse to %s a web address that was attached elsewhere meanwhile',
    async (action) => {
      // Act
      const { status, body } = await callRoute(
        routes(),
        `/web-addresses/mysite/${action}`,
        'POST',
        { distributionName: OTHER_CDN.name, loaded: { resourceArn: `${ARN_PREFIX}/old` } },
      );

      // Assert
      expect(status).toBe(409);
      expect(body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
      expect(sentAssociations()).toEqual([]);
    },
  );

  it('should detach a web address from the resource of the page', async () => {
    // Act
    const { status } = await callRoute(routes(), '/web-addresses/mysite/detach', 'POST', {
      loaded: { resourceArn: CDN.arn },
    });

    // Assert
    expect(status).toBe(204);
    expect(sentAssociations()).toEqual([{ subdomainName: 'mysite', action: 'DISASSOCIATE' }]);
  });
});
