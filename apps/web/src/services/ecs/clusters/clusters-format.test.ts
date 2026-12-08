import { describe, expect, it } from 'vitest';

import {
  formatCompute,
  formatContainerInsights,
  formatCpuMemory,
  formatDefaultStrategy,
  formatEcsStatus,
  formatTaskCounts,
  generateResourceName,
  isServiceMoving,
  isTaskMoving,
  splitTaskDefinition,
  statusIndicatorType,
} from './clusters-format';

const FARGATE_STRATEGY = [{ capacityProvider: 'FARGATE', weight: 1, base: 0 }];

describe('clusters-format', () => {
  describe('generateResourceName', () => {
    it('should return an adjective, an animal and a six character suffix', () => {
      // Act
      const name = generateResourceName();

      // Assert
      expect(name).toMatch(/^[a-z]+-[a-z]+-[a-z0-9]{6}$/);
    });
  });

  describe('formatEcsStatus', () => {
    it('should turn upper snake case into sentence case', () => {
      // Act and Assert
      expect(formatEcsStatus('ACTIVE')).toBe('Active');
      expect(formatEcsStatus('IN_PROGRESS')).toBe('In progress');
    });

    it('should show "-" for a missing status', () => {
      // Act and Assert
      expect(formatEcsStatus(null)).toBe('-');
    });
  });

  describe('statusIndicatorType', () => {
    it('should map running, moving, failed and stopped states to indicator types', () => {
      // Act and Assert
      expect(statusIndicatorType('RUNNING')).toBe('success');
      expect(statusIndicatorType('PENDING')).toBe('pending');
      expect(statusIndicatorType('DRAINING')).toBe('in-progress');
      expect(statusIndicatorType('FAILED')).toBe('error');
      expect(statusIndicatorType('STOPPED')).toBe('stopped');
      expect(statusIndicatorType('SOMETHING_ELSE')).toBe('info');
    });
  });

  describe('formatContainerInsights', () => {
    it('should name each Container Insights setting as the console does', () => {
      // Act and Assert
      expect(formatContainerInsights('enhanced')).toBe(
        'Container Insights with enhanced observability',
      );
      expect(formatContainerInsights('enabled')).toBe('Container Insights');
      expect(formatContainerInsights('disabled')).toBe('Default');
      expect(formatContainerInsights(null)).toBe('Default');
    });
  });

  describe('formatDefaultStrategy', () => {
    it('should list the providers or say that there is no default', () => {
      // Act and Assert
      expect(formatDefaultStrategy([])).toBe('No default found');
      expect(
        formatDefaultStrategy([
          ...FARGATE_STRATEGY,
          { capacityProvider: 'FARGATE_SPOT', weight: 1, base: 0 },
        ]),
      ).toBe('FARGATE, FARGATE_SPOT');
    });
  });

  describe('formatTaskCounts', () => {
    it('should say "No tasks running" only when nothing is pending or running', () => {
      // Act and Assert
      expect(formatTaskCounts(0, 0)).toBe('No tasks running');
      expect(formatTaskCounts(1, 2)).toBe('1 Pending | 2 Running');
    });
  });

  describe('formatCompute', () => {
    it('should prefer the strategy over the launch type', () => {
      // Act and Assert
      expect(formatCompute('FARGATE', FARGATE_STRATEGY)).toBe('FARGATE');
      expect(formatCompute('FARGATE', [])).toBe('FARGATE');
      expect(formatCompute(null, [])).toBe('-');
    });
  });

  describe('formatCpuMemory', () => {
    it('should show CPU units as vCPU and MiB as GB', () => {
      // Act and Assert
      expect(formatCpuMemory('256', '512')).toBe('.25 vCPU | .5 GB');
      expect(formatCpuMemory(null, '2048')).toBe('- | 2 GB');
    });
  });

  describe('splitTaskDefinition', () => {
    it('should split at the last colon', () => {
      // Act and Assert
      expect(splitTaskDefinition('web:12')).toEqual({ family: 'web', revision: 12 });
      expect(splitTaskDefinition('web')).toBeNull();
      expect(splitTaskDefinition(null)).toBeNull();
    });
  });

  describe('isTaskMoving', () => {
    it('should be true until the task reaches its desired status', () => {
      // Act and Assert
      expect(isTaskMoving({ lastStatus: 'PENDING', desiredStatus: 'RUNNING' })).toBe(true);
      expect(isTaskMoving({ lastStatus: 'RUNNING', desiredStatus: 'STOPPED' })).toBe(true);
      expect(isTaskMoving({ lastStatus: 'RUNNING', desiredStatus: 'RUNNING' })).toBe(false);
      expect(isTaskMoving({ lastStatus: 'STOPPED', desiredStatus: 'STOPPED' })).toBe(false);
    });
  });

  describe('isServiceMoving', () => {
    const steady = {
      status: 'ACTIVE',
      pendingCount: 0,
      runningCount: 1,
      desiredCount: 1,
      rolloutState: 'COMPLETED',
    };

    it('should be false for a steady service', () => {
      // Act and Assert
      expect(isServiceMoving(steady)).toBe(false);
    });

    it('should be true while deploying, placing tasks or draining', () => {
      // Act and Assert
      expect(isServiceMoving({ ...steady, rolloutState: 'IN_PROGRESS' })).toBe(true);
      expect(isServiceMoving({ ...steady, pendingCount: 1 })).toBe(true);
      expect(isServiceMoving({ ...steady, runningCount: 0 })).toBe(true);
      expect(isServiceMoving({ ...steady, status: 'DRAINING' })).toBe(true);
    });
  });
});
