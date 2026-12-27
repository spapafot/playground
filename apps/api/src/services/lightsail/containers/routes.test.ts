import {
  CreateContainerServiceCommand,
  CreateContainerServiceDeploymentCommand,
  DeleteContainerServiceCommand,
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

const lightsailMock = mockClient(LightsailClient);

const NGINX = { image: 'nginx', ports: { '80': 'HTTP' } };

function routes() {
  return withApiErrors(createContainersRoutes(createTestLightsailContext()));
}

beforeEach(() => {
  lightsailMock.reset();
});

describe('Lightsail container service routes', () => {
  describe('POST /container-services', () => {
    it.each([
      ['an upper-case name', { serviceName: 'Container-Service-1' }],
      ['a name with an underscore', { serviceName: 'container_service' }],
      ['a name ending in a hyphen', { serviceName: 'container-' }],
      ['a name of 64 characters', { serviceName: 'a'.repeat(64) }],
      ['a scale of 21', { scale: 21 }],
      ['a scale of 0', { scale: 0 }],
      ['an unknown power', { power: 'huge' }],
      ['a deployment without containers', { deployment: { containers: {} } }],
      ['a container without an image', { deployment: { containers: { web: { image: ' ' } } } }],
      [
        'a port protocol outside HTTP, HTTPS, TCP and UDP',
        { deployment: { containers: { web: { image: 'nginx', ports: { '80': 'SCTP' } } } } },
      ],
      [
        'port 0',
        { deployment: { containers: { web: { image: 'nginx', ports: { '0': 'TCP' } } } } },
      ],
      [
        'an environment variable name with a hyphen',
        { deployment: { containers: { web: { image: 'nginx', environment: { 'MY-VAR': 'x' } } } } },
      ],
      [
        'a public endpoint on a container that is not deployed',
        {
          deployment: {
            containers: { web: NGINX },
            publicEndpoint: { containerName: 'api', containerPort: 80 },
          },
        },
      ],
      [
        'a public endpoint on a port that is not open',
        {
          deployment: {
            containers: { web: NGINX },
            publicEndpoint: { containerName: 'web', containerPort: 8080 },
          },
        },
      ],
      [
        'success codes outside 200 to 499',
        {
          deployment: {
            containers: { web: NGINX },
            publicEndpoint: {
              containerName: 'web',
              containerPort: 80,
              healthCheck: { successCodes: '200-599' },
            },
          },
        },
      ],
      [
        'a health check path without a leading slash',
        {
          deployment: {
            containers: { web: NGINX },
            publicEndpoint: {
              containerName: 'web',
              containerPort: 80,
              healthCheck: { path: 'health' },
            },
          },
        },
      ],
    ])('should refuse %s', async (_label, overrides) => {
      // Act
      const response = await callRoute(routes(), '/container-services', 'POST', {
        serviceName: 'lc-ls-cs-web',
        power: 'micro',
        scale: 1,
        ...overrides,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
      expect(lightsailMock.commandCalls(CreateContainerServiceCommand)).toHaveLength(0);
    });

    it('should answer 201 with the new service', async () => {
      // Arrange
      lightsailMock.on(CreateContainerServiceCommand).resolves({
        containerService: { containerServiceName: 'lc-ls-cs-web', state: 'PENDING', scale: 1 },
      });

      // Act
      const response = await callRoute(routes(), '/container-services', 'POST', {
        serviceName: 'lc-ls-cs-web',
        power: 'micro',
        scale: 1,
        deployment: {
          containers: { web: NGINX },
          publicEndpoint: {
            containerName: 'web',
            containerPort: 80,
            healthCheck: { path: '/', successCodes: '200,202' },
          },
        },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        containerService: { name: 'lc-ls-cs-web', state: 'PENDING' },
      });
    });

    it('should answer 409 when the name is taken', async () => {
      // Arrange
      const message = "a container service named 'lc-ls-cs-web' already exists in us-east-1";
      lightsailMock
        .on(CreateContainerServiceCommand)
        .rejects(lightsailError('InvalidInputException', message));

      // Act
      const response = await callRoute(routes(), '/container-services', 'POST', {
        serviceName: 'lc-ls-cs-web',
        power: 'micro',
        scale: 1,
      });

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toEqual({ error: { code: 'InvalidInputException', message } });
    });
  });

  it('should answer 404 for a missing service', async () => {
    // Arrange
    lightsailMock
      .on(GetContainerServicesCommand)
      .rejects(lightsailError('NotFoundException', 'The specified resource lc-x does not exist'));

    // Act
    const response = await callRoute(routes(), '/container-services/lc-x');

    // Assert
    expect(response.status).toBe(404);
  });

  describe('PATCH /container-services/:name', () => {
    it('should change the power and scale and answer 204', async () => {
      // Arrange
      lightsailMock.on(UpdateContainerServiceCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/container-services/lc-x', 'PATCH', {
        power: 'small',
        scale: 3,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(lightsailMock.commandCalls(UpdateContainerServiceCommand)[0]?.args[0].input).toEqual({
        serviceName: 'lc-x',
        power: 'small',
        scale: 3,
        isDisabled: undefined,
      });
    });

    it('should refuse an update that changes nothing', async () => {
      // Act
      const response = await callRoute(routes(), '/container-services/lc-x', 'PATCH', {});

      // Assert
      expect(response.status).toBe(400);
      expect(lightsailMock.commandCalls(UpdateContainerServiceCommand)).toHaveLength(0);
    });
  });

  it('should delete a service and answer 204', async () => {
    // Arrange
    lightsailMock.on(DeleteContainerServiceCommand).resolves({});

    // Act
    const response = await callRoute(routes(), '/container-services/lc-x', 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(lightsailMock.commandCalls(DeleteContainerServiceCommand)[0]?.args[0].input).toEqual({
      serviceName: 'lc-x',
    });
  });

  it('should refuse a deployment that was built from an older version', async () => {
    // Arrange
    const path = '/container-services/lc-x/deployments';
    lightsailMock.on(GetContainerServicesCommand).resolves({
      containerServices: [
        {
          containerServiceName: 'lc-x',
          currentDeployment: { version: 1 },
          nextDeployment: { version: 2 },
        },
      ],
    });
    lightsailMock.on(CreateContainerServiceDeploymentCommand).resolves({});
    const deployment = { containers: { web: NGINX } };

    // Act
    const stale = await callRoute(routes(), path, 'POST', { ...deployment, loadedVersion: 1 });
    const first = await callRoute(routes(), path, 'POST', { ...deployment, loadedVersion: null });
    const newest = await callRoute(routes(), path, 'POST', { ...deployment, loadedVersion: 2 });

    // Assert
    expect([stale.status, first.status, newest.status]).toEqual([409, 409, 201]);
    expect(stale.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
    const calls = lightsailMock.commandCalls(CreateContainerServiceDeploymentCommand);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.args[0].input).not.toHaveProperty('loadedVersion');
  });

  it('should refuse a deployment whose endpoint port is not open', async () => {
    // Act
    const response = await callRoute(routes(), '/container-services/lc-x/deployments', 'POST', {
      containers: { web: NGINX },
      publicEndpoint: { containerName: 'web', containerPort: 443 },
    });

    // Assert
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      error: { message: expect.stringContaining('Port 443 is not open on the container web') },
    });
  });
});
