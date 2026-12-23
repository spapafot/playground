import { describe, expect, it } from 'vitest';

import type { TaskDefinition } from '../task-definitions-types';
import {
  createContainerDraft,
  createDefaultValues,
  CREATE_DEFAULT_ROLE,
  fromTaskDefinition,
  generateFamilyName,
  needsExecutionRole,
  parseTaskDefinitionJson,
  renameFamily,
  toRegisterInput,
  toRegistrableJson,
  validateForm,
  type TaskDefinitionFormValues,
} from './task-definition-form-model';

const ROLE_ARN = 'arn:aws:iam::000000000000:role/ecsTaskExecutionRole';

/** The first item; the tests below always have one. */
function first<Item>(items: Item[]): Item {
  const [item] = items;
  if (item === undefined) throw new Error('Expected at least one item');
  return item;
}

function formWithImage(): TaskDefinitionFormValues {
  const values = createDefaultValues('web-app');
  return {
    ...values,
    containers: values.containers.map((container) => ({ ...container, image: 'nginx:latest' })),
  };
}

describe('task definition form model', () => {
  describe('generateFamilyName', () => {
    it('should join two words and six random characters with hyphens', () => {
      expect(generateFamilyName()).toMatch(/^[a-z]+-[a-z]+-[a-z0-9]{6}$/);
    });
  });

  describe('toRegisterInput', () => {
    it('should send the captured defaults for Fargate with awslogs and port 80', () => {
      // Arrange
      const values = formWithImage();

      // Act
      const input = toRegisterInput(values, ROLE_ARN);

      // Assert
      expect(input).toEqual({
        family: 'web-app',
        requiresCompatibilities: ['FARGATE'],
        networkMode: 'awsvpc',
        runtimePlatform: { operatingSystemFamily: 'LINUX', cpuArchitecture: 'X86_64' },
        cpu: '1024',
        memory: '3072',
        executionRoleArn: ROLE_ARN,
        containerDefinitions: [
          {
            name: 'Main',
            image: 'nginx:latest',
            essential: true,
            portMappings: [
              { containerPort: 80, protocol: 'tcp', name: 'main-80-tcp', appProtocol: 'http' },
            ],
            logConfiguration: {
              logDriver: 'awslogs',
              options: {
                'awslogs-group': '/ecs/web-app',
                'awslogs-region': 'us-east-1',
                'awslogs-stream-prefix': 'ecs',
                'awslogs-create-group': 'true',
              },
            },
          },
        ],
      });
    });

    it('should convert the container settings to their API members and units', () => {
      // Arrange
      const values = formWithImage();
      const container = first(values.containers);
      const changed: TaskDefinitionFormValues = {
        ...values,
        ephemeralStorage: '30',
        volumes: [{ name: 'data', base: {} }],
        mountPoints: [
          { containerName: 'Main', sourceVolume: 'data', containerPath: '/data', readOnly: true },
        ],
        tags: [{ key: 'team', value: 'blue' }],
        containers: [
          {
            ...container,
            portMappings: [
              { containerPort: '53', protocol: 'udp', name: 'dns', appProtocol: 'http' },
            ],
            cpu: '0.5',
            memoryHardLimit: '2',
            memorySoftLimit: '1',
            environment: [
              { key: 'MODE', valueType: 'value', value: 'demo' },
              { key: 'DB', valueType: 'valueFrom', value: 'arn:aws:secretsmanager:secret:db' },
            ],
            logCollection: false,
            restartPolicy: true,
            ignoredExitCodes: '0, 1',
            restartAttemptPeriod: '300',
            healthCheck: {
              command: 'CMD-SHELL, curl -f http://localhost/ || exit 1',
              interval: '30',
              timeout: '5',
              startPeriod: '',
              retries: '3',
            },
            entryPoint: 'sh,-c',
            command: 'echo,hello world',
            workingDirectory: '/usr/app',
            ulimits: [{ name: 'nofile', softLimit: '1024', hardLimit: '4096' }],
            dockerLabels: [{ key: 'tier', value: 'web' }],
          },
        ],
      };

      // Act
      const [definition] = toRegisterInput(changed, undefined).containerDefinitions;

      // Assert
      expect(definition).toEqual({
        name: 'Main',
        image: 'nginx:latest',
        essential: true,
        portMappings: [{ containerPort: 53, protocol: 'udp', name: 'dns' }],
        cpu: 512,
        memory: 2048,
        memoryReservation: 1024,
        environment: [{ name: 'MODE', value: 'demo' }],
        secrets: [{ name: 'DB', valueFrom: 'arn:aws:secretsmanager:secret:db' }],
        restartPolicy: { enabled: true, ignoredExitCodes: [0, 1], restartAttemptPeriod: 300 },
        healthCheck: {
          command: ['CMD-SHELL', 'curl -f http://localhost/ || exit 1'],
          interval: 30,
          timeout: 5,
          retries: 3,
        },
        entryPoint: ['sh', '-c'],
        command: ['echo', 'hello world'],
        workingDirectory: '/usr/app',
        ulimits: [{ name: 'nofile', softLimit: 1024, hardLimit: 4096 }],
        dockerLabels: { tier: 'web' },
        mountPoints: [{ sourceVolume: 'data', containerPath: '/data', readOnly: true }],
      });
      expect(toRegisterInput(changed, undefined)).toMatchObject({
        ephemeralStorage: { sizeInGiB: 30 },
        volumes: [{ name: 'data' }],
        tags: [{ key: 'team', value: 'blue' }],
      });
    });
  });

  describe('volumes configured at deployment', () => {
    it('should accept one of them and refuse a second', () => {
      // Arrange
      const launchVolume = { base: { configuredAtLaunch: true } };
      const values = { ...formWithImage(), volumes: [{ ...launchVolume, name: 'data' }] };
      const twoVolumes = {
        ...values,
        volumes: [...values.volumes, { ...launchVolume, name: 'b' }],
      };

      // Act
      const input = toRegisterInput(values, undefined);

      // Assert
      expect(input).toMatchObject({ volumes: [{ name: 'data', configuredAtLaunch: true }] });
      expect(validateForm(values, CREATE_DEFAULT_ROLE)).toEqual({});
      expect(validateForm(twoVolumes, CREATE_DEFAULT_ROLE)).toEqual({
        'volumes.1': 'Only one volume can be configured at deployment.',
      });
    });
  });

  describe('renameFamily', () => {
    it('should move the log groups that still follow the family name', () => {
      const values = formWithImage();
      const second = { ...createContainerDraft('web-app', false), name: 'side' };
      second.logOptions = second.logOptions.map((option) =>
        option.key === 'awslogs-group' ? { ...option, value: '/custom' } : option,
      );

      const renamed = renameFamily(
        { ...values, containers: [...values.containers, second] },
        'api',
      );

      const groups = renamed.containers.map(
        (container) => container.logOptions.find((option) => option.key === 'awslogs-group')?.value,
      );
      expect(renamed.family).toBe('api');
      expect(groups).toEqual(['/ecs/api', '/custom']);
    });
  });

  describe('fromTaskDefinition', () => {
    const described: TaskDefinition = {
      taskDefinitionArn: 'arn:aws:ecs:us-east-1:000000000000:task-definition/web:3',
      family: 'web',
      revision: 3,
      status: 'ACTIVE',
      requiresCompatibilities: ['FARGATE'],
      compatibilities: ['EC2', 'FARGATE'],
      networkMode: 'awsvpc',
      cpu: '512',
      memory: '2048',
      pidMode: 'task',
      runtimePlatform: { operatingSystemFamily: 'LINUX', cpuArchitecture: 'ARM64' },
      executionRoleArn: ROLE_ARN,
      enableFaultInjection: true,
      containerDefinitions: [
        {
          name: 'web',
          image: 'nginx:latest',
          cpu: 0,
          essential: true,
          portMappings: [
            { containerPort: 8080, hostPort: 8080, protocol: 'tcp', name: 'web-8080' },
          ],
          environment: [],
          systemControls: [],
          logConfiguration: {
            logDriver: 'awslogs',
            options: { 'awslogs-group': '/ecs/web', 'awslogs-region': 'us-east-1' },
          },
        },
      ],
    };

    it('should prefill the form so a new revision keeps every registrable member', () => {
      // Arrange
      const values = fromTaskDefinition(described, { team: 'blue' });

      // Act
      const input = toRegisterInput(values, values.executionRole);

      // Assert
      expect(values.operatingSystem).toBe('LINUX/ARM64');
      expect(first(first(values.containers).portMappings).containerPort).toBe('8080');
      expect(input).toMatchObject({
        family: 'web',
        cpu: '512',
        memory: '2048',
        pidMode: 'task',
        enableFaultInjection: true,
        executionRoleArn: ROLE_ARN,
        tags: [{ key: 'team', value: 'blue' }],
      });
      expect(input.containerDefinitions[0]).toEqual({
        name: 'web',
        image: 'nginx:latest',
        essential: true,
        systemControls: [],
        portMappings: [{ containerPort: 8080, protocol: 'tcp', name: 'web-8080' }],
        logConfiguration: {
          logDriver: 'awslogs',
          options: { 'awslogs-group': '/ecs/web', 'awslogs-region': 'us-east-1' },
        },
      });
      expect(input).not.toHaveProperty('revision');
      expect(input).not.toHaveProperty('status');
    });

    it('should keep a log driver the form does not offer when log collection stays off', () => {
      const withJsonFile: TaskDefinition = {
        ...described,
        containerDefinitions: [
          { name: 'web', image: 'nginx', logConfiguration: { logDriver: 'json-file' } },
        ],
      };

      const values = fromTaskDefinition(withJsonFile, {});
      const definition = first(toRegisterInput(values, undefined).containerDefinitions);

      expect(first(values.containers).logCollection).toBe(false);
      expect(definition.logConfiguration).toEqual({ logDriver: 'json-file' });
    });
  });

  describe('JSON mode', () => {
    it('should turn a described revision into registrable JSON with its tags', () => {
      const json = toRegistrableJson(
        { family: 'web', revision: 2, status: 'ACTIVE', cpu: '256', containerDefinitions: [] },
        { team: 'blue' },
      );

      expect(json).toEqual({
        family: 'web',
        cpu: '256',
        containerDefinitions: [],
        tags: [{ key: 'team', value: 'blue' }],
      });
    });

    it('should drop read-only members from pasted JSON', () => {
      const parsed = parseTaskDefinitionJson(
        JSON.stringify({
          family: 'web',
          taskDefinitionArn: 'arn',
          revision: 4,
          registeredAt: '2026-12-08',
          containerDefinitions: [{ name: 'a', image: 'nginx' }],
        }),
      );

      expect(parsed).toEqual({
        input: { family: 'web', containerDefinitions: [{ name: 'a', image: 'nginx' }] },
      });
    });

    it.each([
      ['text that is not JSON', '{ family', /^Invalid JSON/],
      ['an array', '[]', /JSON object/],
      ['an object without containers', '{"family":"web"}', /containerDefinitions/],
    ])('should report %s', (_label, text, message) => {
      expect(parseTaskDefinitionJson(text).error).toMatch(message);
    });
  });

  describe('validateForm', () => {
    it('should accept the defaults once the image is set', () => {
      expect(validateForm(formWithImage(), CREATE_DEFAULT_ROLE)).toEqual({});
    });

    it('should accept Docker labels that the rules of AWS tags would refuse', () => {
      // Arrange
      const values = formWithImage();
      const container = first(values.containers);
      const labelled: TaskDefinitionFormValues = {
        ...values,
        containers: [
          {
            ...container,
            dockerLabels: [
              { key: 'aws:label', value: 'x'.repeat(300) },
              { key: 'aws:label', value: 'again' },
            ],
          },
        ],
      };

      // Act
      const errors = validateForm(labelled, CREATE_DEFAULT_ROLE);

      // Assert
      expect(errors).toEqual({ 'containers.0.dockerLabels.1': 'Tag keys must be unique.' });
    });

    it('should ask for an execution role while log collection is on', () => {
      const values = formWithImage();

      const errors = validateForm(values, '');

      expect(needsExecutionRole(values)).toBe(true);
      expect(errors.executionRole).toMatch(/task execution role/);
    });

    it('should report the field errors the console constraints describe', () => {
      // Arrange
      const values = formWithImage();
      const container = first(values.containers);
      const invalid: TaskDefinitionFormValues = {
        ...values,
        family: 'bad family',
        ephemeralStorage: '10',
        containers: [
          {
            ...container,
            essential: false,
            image: '',
            portMappings: [{ ...first(container.portMappings), containerPort: '70000' }],
            memoryHardLimit: '8',
            healthCheck: {
              command: 'CMD, true',
              interval: '1',
              timeout: '',
              startPeriod: '',
              retries: '',
            },
            stopTimeout: '500',
          },
          { ...container, id: 'second' },
        ],
      };

      // Act
      const errors = validateForm(invalid, CREATE_DEFAULT_ROLE);

      // Assert
      expect(Object.keys(errors).sort()).toEqual(
        [
          'containers.0.healthCheck.interval',
          'containers.0.image',
          'containers.0.memoryHardLimit',
          'containers.0.portMappings.0',
          'containers.0.stopTimeout',
          'containers.1.name',
          'ephemeralStorage',
          'family',
        ].sort(),
      );
    });

    it('should require at least one essential container', () => {
      const values = formWithImage();
      const noEssential = {
        ...values,
        containers: values.containers.map((container) => ({ ...container, essential: false })),
      };

      expect(validateForm(noEssential, CREATE_DEFAULT_ROLE).containers).toBe(
        'Each task definition must have at least one essential container.',
      );
    });
  });
});
