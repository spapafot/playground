import {
  type ContainerService,
  CreateContainerServiceCommand,
  CreateContainerServiceDeploymentCommand,
  GetContainerServiceDeploymentsCommand,
  GetContainerServicesCommand,
  LightsailClient,
} from '@aws-sdk/client-lightsail';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestLightsailContext } from '../lightsail-test-context.js';
import {
  createContainerService,
  createDeployment,
  listContainerServices,
  listDeployments,
  toContainerServiceDetail,
  toSdkDeployment,
} from './container-services-service.js';

const lightsailMock = mockClient(LightsailClient);
const context = createTestLightsailContext();

// Shaped like the emulator's answer (probe of 2026-11-21)
const runningService: ContainerService = {
  containerServiceName: 'lc-ls-cs-web',
  arn: 'arn:aws:lightsail:us-east-1:000000000000:ContainerService/abc',
  createdAt: new Date('2026-11-21T13:53:06.343Z'),
  location: { availabilityZone: 'all', regionName: 'us-east-1' },
  resourceType: 'ContainerService',
  tags: [{ key: 'team', value: 'web' }, { key: 'solo' }],
  power: 'nano',
  powerId: 'nano-1',
  state: 'RUNNING',
  scale: 2,
  currentDeployment: {
    version: 1,
    state: 'ACTIVE',
    containers: {
      web: {
        image: 'nginx:latest',
        command: ['nginx', '-g', 'daemon off;'],
        environment: { MODE: 'prod', A: '1' },
        ports: { '443': 'HTTPS', '80': 'HTTP' },
      },
      cache: { image: 'redis', ports: { '6379': 'TCP' } },
    },
    publicEndpoint: {
      containerName: 'web',
      containerPort: 80,
      healthCheck: {
        healthyThreshold: 2,
        unhealthyThreshold: 2,
        timeoutSeconds: 2,
        intervalSeconds: 5,
        path: '/health',
        successCodes: '200-299',
      },
    },
    createdAt: new Date('2026-11-21T13:53:06.343Z'),
  },
  isDisabled: false,
  principalArn:
    'arn:aws:iam::000000000000:role/amazon/lightsail/us-east-1/containers/lc-ls-cs-web/x',
  privateDomainName: 'lc-ls-cs-web.service.local',
  publicDomainNames: {},
  url: 'https://127.0.0.1:9297/lightsail-container-service/us-east-1/lc-ls-cs-web/x',
};

beforeEach(() => {
  lightsailMock.reset();
});

describe('container services service', () => {
  describe('toContainerServiceDetail', () => {
    it('should turn the deployment maps into lists sorted by container name and port', () => {
      // Act
      const detail = toContainerServiceDetail(runningService, 'us-east-1');

      // Assert
      expect(detail).toMatchObject({
        name: 'lc-ls-cs-web',
        power: 'nano',
        powerId: 'nano-1',
        scale: 2,
        state: 'RUNNING',
        stateDetail: null,
        location: { regionName: 'us-east-1', availabilityZone: 'all' },
        currentDeploymentVersion: 1,
        nextDeployment: null,
        tags: [
          { key: 'team', value: 'web' },
          { key: 'solo', value: null },
        ],
      });
      expect(detail.currentDeployment?.containers).toEqual([
        {
          containerName: 'cache',
          image: 'redis',
          command: [],
          environment: [],
          ports: [{ port: 6379, protocol: 'TCP' }],
        },
        {
          containerName: 'web',
          image: 'nginx:latest',
          command: ['nginx', '-g', 'daemon off;'],
          environment: [
            { key: 'MODE', value: 'prod' },
            { key: 'A', value: '1' },
          ],
          ports: [
            { port: 80, protocol: 'HTTP' },
            { port: 443, protocol: 'HTTPS' },
          ],
        },
      ]);
      expect(detail.currentDeployment?.publicEndpoint).toEqual({
        containerName: 'web',
        containerPort: 80,
        healthCheck: {
          path: '/health',
          successCodes: '200-299',
          healthyThreshold: 2,
          unhealthyThreshold: 2,
          timeoutSeconds: 2,
          intervalSeconds: 5,
        },
      });
    });

    it('should list custom domains by certificate and keep the state detail', () => {
      // Arrange
      const service: ContainerService = {
        ...runningService,
        state: 'DEPLOYING',
        stateDetail: { code: 'CREATING_DEPLOYMENT', message: 'Creating deployment version 2' },
        publicDomainNames: { 'lc-cert-b': ['b.example.com'], 'lc-cert-a': ['a.example.com'] },
      };

      // Act
      const detail = toContainerServiceDetail(service, 'us-east-1');

      // Assert
      expect(detail.stateDetail).toEqual({
        code: 'CREATING_DEPLOYMENT',
        message: 'Creating deployment version 2',
      });
      expect(detail.publicDomainNames).toEqual([
        { certificateName: 'lc-cert-a', domainNames: ['a.example.com'] },
        { certificateName: 'lc-cert-b', domainNames: ['b.example.com'] },
      ]);
    });
  });

  it('should leave empty commands, environments and ports out of the SDK request', () => {
    // Act
    const request = toSdkDeployment({
      containers: { app: { image: 'busybox', command: [], environment: {}, ports: {} } },
    });

    // Assert
    expect(request).toEqual({
      containers: {
        app: { image: 'busybox', command: undefined, environment: undefined, ports: undefined },
      },
      publicEndpoint: undefined,
    });
  });

  it('should list the container services as summaries', async () => {
    // Arrange
    lightsailMock.on(GetContainerServicesCommand).resolves({ containerServices: [runningService] });

    // Act
    const services = await listContainerServices(context);

    // Assert
    expect(services).toHaveLength(1);
    expect(services[0]).not.toHaveProperty('currentDeployment');
    expect(services[0]?.currentDeploymentVersion).toBe(1);
  });

  it('should create a service with its tags and first deployment', async () => {
    // Arrange
    lightsailMock
      .on(CreateContainerServiceCommand)
      .resolves({ containerService: { ...runningService, state: 'PENDING' } });

    // Act
    const service = await createContainerService(context, {
      serviceName: 'lc-ls-cs-web',
      power: 'nano',
      scale: 2,
      tags: [{ key: 'team', value: 'web' }, { key: 'solo' }],
      deployment: {
        containers: {
          web: { image: 'nginx', command: [], environment: { A: '1' }, ports: { '80': 'HTTP' } },
        },
        publicEndpoint: { containerName: 'web', containerPort: 80, healthCheck: { path: '/' } },
      },
    });

    // Assert
    expect(service.state).toBe('PENDING');
    expect(lightsailMock.commandCalls(CreateContainerServiceCommand)[0]?.args[0].input).toEqual({
      serviceName: 'lc-ls-cs-web',
      power: 'nano',
      scale: 2,
      tags: [{ key: 'team', value: 'web' }, { key: 'solo' }],
      deployment: {
        containers: {
          web: {
            image: 'nginx',
            command: undefined,
            environment: { A: '1' },
            ports: { '80': 'HTTP' },
          },
        },
        publicEndpoint: { containerName: 'web', containerPort: 80, healthCheck: { path: '/' } },
      },
    });
  });

  it('should send a new deployment and answer the service with its next deployment', async () => {
    // Arrange
    lightsailMock.on(CreateContainerServiceDeploymentCommand).resolves({
      containerService: {
        ...runningService,
        state: 'DEPLOYING',
        nextDeployment: { version: 2, state: 'ACTIVATING', containers: { app: { image: 'x' } } },
      },
    });

    // Act
    const service = await createDeployment(context, 'lc-ls-cs-web', {
      containers: { app: { image: 'x', command: ['run'], environment: {}, ports: {} } },
    });

    // Assert
    expect(service.nextDeployment).toMatchObject({ version: 2, state: 'ACTIVATING' });
    expect(
      lightsailMock.commandCalls(CreateContainerServiceDeploymentCommand)[0]?.args[0].input,
    ).toEqual({
      serviceName: 'lc-ls-cs-web',
      containers: {
        app: { image: 'x', command: ['run'], environment: undefined, ports: undefined },
      },
      publicEndpoint: undefined,
    });
  });

  it('should list the deployment versions newest first', async () => {
    // Arrange
    lightsailMock.on(GetContainerServiceDeploymentsCommand).resolves({
      deployments: [
        { version: 1, state: 'INACTIVE' },
        { version: 3, state: 'ACTIVE' },
        { version: 2, state: 'INACTIVE' },
      ],
    });

    // Act
    const deployments = await listDeployments(context, 'lc-ls-cs-web');

    // Assert
    expect(deployments.map((deployment) => deployment.version)).toEqual([3, 2, 1]);
  });
});
