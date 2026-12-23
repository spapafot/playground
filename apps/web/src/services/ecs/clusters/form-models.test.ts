import { describe, expect, it } from 'vitest';

import { clusterDetail } from './clusters-test-data';
import {
  DEFAULT_CLUSTER_SETTINGS,
  fromClusterDetail,
  toClusterSettingsInput,
  validateClusterName,
  validateExecuteCommandLogging,
} from './cluster-form-model';
import {
  activeRevisions,
  DEFAULT_NETWORK,
  defaultCompute,
  hasComputeErrors,
  parseTaskDefinitionParam,
  taskDefinitionValue,
  toComputeInput,
  toNetworkInput,
  validateCompute,
  validateNetwork,
} from './workload-form-model';

describe('cluster-form-model', () => {
  describe('validateClusterName', () => {
    it('should accept letters, numbers, hyphens and underscores only', () => {
      // Act and Assert
      expect(validateClusterName('dev_cluster-1')).toBeNull();
      expect(validateClusterName('')).toBe('Enter a cluster name.');
      expect(validateClusterName('dev cluster')).toMatch(/^Cluster name must be 1 to 255/);
    });
  });

  describe('validateExecuteCommandLogging', () => {
    it('should ask for a log group or a bucket when logging is overridden', () => {
      // Arrange
      const override = { ...DEFAULT_CLUSTER_SETTINGS, executeCommandLogging: 'OVERRIDE' as const };

      // Act and Assert
      expect(validateExecuteCommandLogging(override)).toBe(
        'Enter a CloudWatch log group, an Amazon S3 bucket, or both.',
      );
      expect(validateExecuteCommandLogging({ ...override, s3BucketName: 'logs' })).toBeNull();
      expect(validateExecuteCommandLogging(DEFAULT_CLUSTER_SETTINGS)).toBeNull();
    });
  });

  describe('toClusterSettingsInput', () => {
    it('should drop the override fields unless logging is overridden', () => {
      // Arrange
      const values = {
        ...DEFAULT_CLUSTER_SETTINGS,
        containerInsights: 'enhanced' as const,
        cloudWatchLogGroupName: '/ecs/exec',
      };

      // Act
      const input = toClusterSettingsInput(values);

      // Assert
      expect(input).toEqual({
        containerInsights: 'enhanced',
        executeCommand: {
          kmsKeyId: null,
          logging: 'DEFAULT',
          cloudWatchLogGroupName: null,
          s3BucketName: null,
          s3KeyPrefix: null,
        },
        managedStorage: null,
        defaultNamespace: null,
      });
    });

    it('should send managed storage when either key is set', () => {
      // Arrange
      const values = { ...DEFAULT_CLUSTER_SETTINGS, fargateEphemeralStorageKmsKeyId: 'key-1' };

      // Act
      const input = toClusterSettingsInput(values);

      // Assert
      expect(input.managedStorage).toEqual({
        kmsKeyId: null,
        fargateEphemeralStorageKmsKeyId: 'key-1',
      });
    });
  });

  describe('fromClusterDetail', () => {
    it('should read the stored settings back into the form', () => {
      // Arrange
      const cluster = clusterDetail('dev', {
        containerInsights: 'enabled',
        executeCommand: {
          kmsKeyId: 'key-1',
          logging: 'OVERRIDE',
          cloudWatchLogGroupName: '/ecs/exec',
          s3BucketName: null,
          s3KeyPrefix: null,
        },
      });

      // Act
      const values = fromClusterDetail(cluster);

      // Assert
      expect(values).toEqual({
        ...DEFAULT_CLUSTER_SETTINGS,
        containerInsights: 'enabled',
        executeCommandKmsKeyId: 'key-1',
        executeCommandLogging: 'OVERRIDE',
        cloudWatchLogGroupName: '/ecs/exec',
      });
    });
  });
});

describe('workload-form-model', () => {
  describe('defaultCompute', () => {
    it("should start from the cluster's default strategy, or FARGATE alone", () => {
      // Act and Assert
      expect(defaultCompute([{ capacityProvider: 'FARGATE_SPOT', weight: 2, base: 1 }])).toEqual({
        mode: 'strategy',
        strategy: [{ capacityProvider: 'FARGATE_SPOT', base: '1', weight: '2' }],
        platformVersion: 'LATEST',
      });
      expect(defaultCompute([]).strategy).toEqual([
        { capacityProvider: 'FARGATE', base: '0', weight: '1' },
      ]);
    });
  });

  describe('validateCompute', () => {
    it('should refuse repeated providers, two bases and all-zero weights', () => {
      // Arrange
      const values = {
        mode: 'strategy' as const,
        platformVersion: 'LATEST',
        strategy: [
          { capacityProvider: 'FARGATE', base: '1', weight: '0' },
          { capacityProvider: 'FARGATE', base: '1', weight: '0' },
        ],
      };

      // Act
      const errors = validateCompute(values);

      // Assert
      expect(errors.rows[1]?.capacityProvider).toBe('Each capacity provider can be used once.');
      expect(errors.strategy).toBe('At least one capacity provider needs a weight above 0.');
      expect(hasComputeErrors(errors)).toBe(true);
    });

    it('should refuse two providers with a base above 0', () => {
      // Arrange
      const values = {
        mode: 'strategy' as const,
        platformVersion: 'LATEST',
        strategy: [
          { capacityProvider: 'FARGATE', base: '1', weight: '1' },
          { capacityProvider: 'FARGATE_SPOT', base: '2', weight: '1' },
        ],
      };

      // Act
      const errors = validateCompute(values);

      // Assert
      expect(errors.strategy).toBe('Only one capacity provider can have a base above 0.');
    });

    it('should not check the strategy when the launch type is chosen', () => {
      // Arrange
      const values = { mode: 'launchType' as const, platformVersion: 'LATEST', strategy: [] };

      // Act
      const errors = validateCompute(values);

      // Assert
      expect(hasComputeErrors(errors)).toBe(false);
    });
  });

  describe('toComputeInput', () => {
    it('should send either the launch type or the strategy', () => {
      // Act and Assert
      expect(
        toComputeInput({ mode: 'launchType', platformVersion: '1.4.0', strategy: [] }),
      ).toEqual({ launchType: 'FARGATE', platformVersion: '1.4.0' });
      expect(toComputeInput(defaultCompute([]))).toEqual({
        capacityProviderStrategy: [{ capacityProvider: 'FARGATE', base: 0, weight: 1 }],
        platformVersion: 'LATEST',
      });
    });
  });

  describe('networking', () => {
    it('should need at least one subnet', () => {
      // Act and Assert
      expect(validateNetwork(DEFAULT_NETWORK)).toBe('Choose at least one subnet.');
      expect(validateNetwork({ ...DEFAULT_NETWORK, subnetIds: ['subnet-1'] })).toBeNull();
    });

    it('should send empty lists for subnets and groups not loaded yet', () => {
      // Act and Assert
      expect(toNetworkInput({ ...DEFAULT_NETWORK, assignPublicIp: false })).toEqual({
        subnets: [],
        securityGroups: [],
        assignPublicIp: false,
      });
    });
  });

  describe('task definition choice', () => {
    it('should read "family:revision" and "family" from the query', () => {
      // Act and Assert
      expect(parseTaskDefinitionParam('web:3')).toEqual({ family: 'web', revision: 3 });
      expect(parseTaskDefinitionParam('web')).toEqual({ family: 'web', revision: null });
      expect(parseTaskDefinitionParam(null)).toEqual({ family: null, revision: null });
    });

    it('should list active revisions newest first', () => {
      // Arrange
      const revision = (number: number, status: string) => ({
        revision: number,
        status,
        taskDefinitionArn: `arn:web:${number}`,
        registeredAt: null,
      });

      // Act
      const revisions = activeRevisions([
        revision(1, 'ACTIVE'),
        revision(3, 'INACTIVE'),
        revision(2, 'ACTIVE'),
      ]);

      // Assert
      expect(revisions).toEqual([2, 1]);
    });

    it('should give a value only when both parts are chosen', () => {
      // Act and Assert
      expect(taskDefinitionValue({ family: 'web', revision: 2 })).toBe('web:2');
      expect(taskDefinitionValue({ family: 'web', revision: null })).toBeNull();
      expect(taskDefinitionValue({ family: 'web', revision: 'latest' })).toBe('web');
    });
  });
});
