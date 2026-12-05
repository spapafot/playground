import { describe, expect, it } from 'vitest';

import { testDeployment } from './containers-test-data';
import {
  type DeploymentDraft,
  deploymentDraftFrom,
  emptyContainerDraft,
  newDeploymentDraft,
  removeContainer,
  toDeploymentInput,
  validateDeploymentDraft,
} from './deployment-form';

function draftWith(changes: Partial<DeploymentDraft>): DeploymentDraft {
  return { ...newDeploymentDraft(), ...changes };
}

describe('deployment form', () => {
  it('should send the current deployment back unchanged, health check timings included', () => {
    // Arrange
    const draft = deploymentDraftFrom(testDeployment());

    // Act
    const input = toDeploymentInput(draft);

    // Assert
    expect(validateDeploymentDraft(draft)).toBeNull();
    expect(input).toEqual({
      containers: {
        web: {
          image: 'nginx:latest',
          command: ['nginx', '-g', 'daemon off;'],
          environment: { MODE: 'prod' },
          ports: { '80': 'HTTP', '443': 'HTTPS' },
        },
      },
      publicEndpoint: {
        containerName: 'web',
        containerPort: 80,
        healthCheck: {
          path: '/health',
          successCodes: '200-299',
          healthyThreshold: 3,
          unhealthyThreshold: 2,
          timeoutSeconds: 2,
          intervalSeconds: 5,
        },
      },
    });
  });

  it('should start from one empty container without a deployment', () => {
    // Act
    const draft = deploymentDraftFrom(null);

    // Assert
    expect(draft.containers).toEqual([emptyContainerDraft()]);
    expect(draft.endpointIndex).toBeNull();
    expect(draft.healthCheckPath).toBe('/');
    expect(draft.successCodes).toBe('200-499');
  });

  it('should explain every problem of a container', () => {
    // Arrange
    const draft = draftWith({
      containers: [
        {
          name: 'Web',
          image: ' ',
          command: 'sh -c "echo',
          environment: [
            { key: '1ST', value: '' },
            { key: 'A', value: '' },
            { key: 'A', value: '' },
          ],
          ports: [
            { port: '80', protocol: 'HTTP' },
            { port: '80', protocol: 'TCP' },
            { port: '70000', protocol: 'TCP' },
          ],
        },
      ],
    });

    // Act
    const errors = validateDeploymentDraft(draft);

    // Assert
    expect(errors?.containers[0]).toEqual({
      name: 'Use lower-case letters, numbers and hyphens; start and end with a letter or number.',
      image: 'Enter an image, for example nginx:latest.',
      command: 'Close the quote in the launch command.',
      environmentKeys: {
        0: 'Use letters, numbers and underscores, not starting with a number.',
        2: 'Each key can be used once.',
      },
      ports: { 1: 'Each port can be opened once.', 2: 'Enter a port from 1 to 65535.' },
    });
  });

  it('should refuse two containers with the same name', () => {
    // Arrange
    const container = { ...emptyContainerDraft(), name: 'web', image: 'nginx' };
    const draft = draftWith({ containers: [container, container] });

    // Act
    const errors = validateDeploymentDraft(draft);

    // Assert
    expect(errors?.containers[0]?.name).toBeUndefined();
    expect(errors?.containers[1]?.name).toBe('Each container needs a different name.');
  });

  it('should ask for an HTTP or HTTPS port on the public endpoint container', () => {
    // Arrange
    const draft = draftWith({
      containers: [
        {
          ...emptyContainerDraft(),
          name: 'db',
          image: 'postgres',
          ports: [{ port: '5432', protocol: 'TCP' }],
        },
      ],
      endpointIndex: 0,
      healthCheckPath: 'health',
      successCodes: '200-599',
    });

    // Act
    const errors = validateDeploymentDraft(draft);

    // Assert
    expect(errors).toMatchObject({
      endpointPort: 'Open an HTTP or HTTPS port on this container to make it the public endpoint.',
      healthCheckPath: 'Start the path with /.',
      successCodes: 'Use HTTP codes from 200 to 499, for example 200-299 or 200,202.',
    });
  });

  it('should keep the public endpoint on the same container when an earlier one is removed', () => {
    // Arrange
    const draft = draftWith({
      containers: [
        { ...emptyContainerDraft(), name: 'first' },
        { ...emptyContainerDraft(), name: 'second' },
      ],
      endpointIndex: 1,
      endpointPort: '80',
    });

    // Act
    const afterRemovingFirst = removeContainer(draft, 0);
    const afterRemovingEndpoint = removeContainer(draft, 1);

    // Assert
    expect(afterRemovingFirst.endpointIndex).toBe(0);
    expect(afterRemovingFirst.endpointPort).toBe('80');
    expect(afterRemovingEndpoint.endpointIndex).toBeNull();
    expect(afterRemovingEndpoint.endpointPort).toBe('');
  });
});
