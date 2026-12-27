import {
  GetContainerServicesCommand,
  LightsailClient,
  UpdateContainerServiceCommand,
} from '@aws-sdk/client-lightsail';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  callRoute,
  createTestLightsailContext,
  lightsailError,
  withApiErrors,
} from '../lightsail-test-context.js';
import { createContainersRoutes } from './routes.js';

const SERVICE_PATH = '/container-services/shop';

const lightsailMock = mockClient(LightsailClient);

function call(path: string, method: string, body?: unknown) {
  const routes = withApiErrors(createContainersRoutes(createTestLightsailContext()));
  return callRoute(routes, `${SERVICE_PATH}${path}`, method, body);
}

function sentDomainNames() {
  return lightsailMock
    .commandCalls(UpdateContainerServiceCommand)
    .map((sent) => sent.args[0].input);
}

beforeEach(() => {
  lightsailMock.reset();
  lightsailMock.on(UpdateContainerServiceCommand).resolves({});
  lightsailMock.on(GetContainerServicesCommand).resolves({
    containerServices: [
      {
        containerServiceName: 'shop',
        publicDomainNames: { main: ['example.com', 'www.example.com'], other: ['example.org'] },
      },
    ],
  });
});

describe('Lightsail container service custom domains', () => {
  it('should attach a certificate and keep the others', async () => {
    // Act
    const response = await call('/certificates', 'POST', { certificateName: 'third' });

    // Assert
    expect(response.status).toBe(204);
    expect(sentDomainNames()).toEqual([
      {
        serviceName: 'shop',
        publicDomainNames: {
          main: ['example.com', 'www.example.com'],
          other: ['example.org'],
          third: [],
        },
      },
    ]);
  });

  it('should keep the domains of a certificate that is attached already', async () => {
    // Act
    await call('/certificates', 'POST', { certificateName: 'other' });

    // Assert
    expect(sentDomainNames()[0]?.publicDomainNames).toMatchObject({ other: ['example.org'] });
  });

  it('should add a domain in lower case to its certificate only', async () => {
    // Act
    const response = await call('/domains', 'POST', {
      certificateName: 'other',
      domainName: ' WWW.example.org ',
    });

    // Assert
    expect(response.status).toBe(204);
    expect(sentDomainNames()[0]?.publicDomainNames).toEqual({
      main: ['example.com', 'www.example.com'],
      other: ['example.org', 'www.example.org'],
    });
  });

  it('should refuse a domain that another container service has by now', async () => {
    // Arrange
    lightsailMock.on(GetContainerServicesCommand).resolves({
      containerServices: [
        { containerServiceName: 'blog', publicDomainNames: { own: ['new.example.org'] } },
      ],
    });
    lightsailMock.on(GetContainerServicesCommand, { serviceName: 'shop' }).resolves({
      containerServices: [{ containerServiceName: 'shop', publicDomainNames: { other: [] } }],
    });

    // Act
    const response = await call('/domains', 'POST', {
      certificateName: 'other',
      domainName: 'new.example.org',
    });

    // Assert
    expect(response.status).toBe(409);
    expect(JSON.stringify(response.body)).toContain(
      'The container service blog already has the domain new.example.org.',
    );
    expect(sentDomainNames()).toEqual([]);
  });

  it('should keep every domain of adds that arrive together, up to the limit', async () => {
    // Arrange
    let publicDomainNames: Record<string, string[]> = { main: [] };
    lightsailMock.on(GetContainerServicesCommand).callsFake(() => ({
      containerServices: [{ containerServiceName: 'shop', publicDomainNames }],
    }));
    lightsailMock.on(UpdateContainerServiceCommand).callsFake((input) => {
      publicDomainNames = input.publicDomainNames;
      return {};
    });
    const domainNames = ['a', 'b', 'c', 'd', 'e'].map((label) => `${label}.example.com`);

    // Act
    const responses = await Promise.all(
      domainNames.map((domainName) =>
        call('/domains', 'POST', { certificateName: 'main', domainName }),
      ),
    );

    // Assert
    expect(responses.map(({ status }) => status)).toEqual([204, 204, 204, 204, 409]);
    expect(publicDomainNames).toEqual({ main: domainNames.slice(0, 4) });
    expect(JSON.stringify(responses[4]?.body)).toContain('shop has 4 custom domains');
  });

  it('should not attach a certificate again that was detached meanwhile', async () => {
    // Act
    const response = await call('/domains', 'POST', {
      certificateName: 'gone',
      domainName: 'gone.example.com',
    });

    // Assert
    expect(response.status).toBe(409);
    expect(JSON.stringify(response.body)).toContain(
      'The certificate gone is not attached to shop.',
    );
    expect(sentDomainNames()).toEqual([]);
  });

  it('should remove one domain and keep its certificate attached', async () => {
    // Act
    const response = await call('/certificates/other/domains/example.org', 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(sentDomainNames()[0]?.publicDomainNames).toEqual({
      main: ['example.com', 'www.example.com'],
      other: [],
    });
  });

  it('should detach a certificate with the domains that the user was told about', async () => {
    // Act
    const outdated = await call('/certificates/main/detach', 'POST', { loaded: ['example.com'] });
    const detached = await call('/certificates/main/detach', 'POST', {
      loaded: ['example.com', 'www.example.com'],
    });

    // Assert
    expect([outdated.status, detached.status]).toEqual([409, 204]);
    expect(sentDomainNames().map((input) => input.publicDomainNames)).toEqual([
      { other: ['example.org'] },
    ]);
  });

  it('should pass on that a certificate is not issued', async () => {
    // Arrange
    lightsailMock
      .on(UpdateContainerServiceCommand)
      .rejects(lightsailError('InvalidInputException', 'The certificate new is FAILED'));

    // Act
    const response = await call('/certificates', 'POST', { certificateName: 'new' });

    // Assert
    expect(response.status).toBe(400);
  });
});
