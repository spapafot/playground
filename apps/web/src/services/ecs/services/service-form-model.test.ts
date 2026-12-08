import { describe, expect, it } from 'vitest';

import {
  DEFAULT_DEPLOYMENT,
  fromDeploymentSettings,
  hasDeploymentErrors,
  toDeploymentInput,
  validateDeployment,
  validateServiceName,
} from './service-form-model';

describe('service-form-model', () => {
  describe('validateServiceName', () => {
    it('should accept letters, numbers, hyphens and underscores only', () => {
      // Act and Assert
      expect(validateServiceName('web_api-1')).toBeNull();
      expect(validateServiceName('')).toBe('Enter a service name.');
      expect(validateServiceName('web api')).toMatch(/^Up to 255 letters/);
    });
  });

  describe('validateDeployment', () => {
    it('should accept the defaults', () => {
      // Act
      const errors = validateDeployment(DEFAULT_DEPLOYMENT);

      // Assert
      expect(hasDeploymentErrors(errors)).toBe(false);
    });

    it('should refuse a maximum below the minimum and numbers out of range', () => {
      // Arrange
      const values = {
        ...DEFAULT_DEPLOYMENT,
        desiredCount: '-1',
        minimumHealthyPercent: '100',
        maximumPercent: '50',
      };

      // Act
      const errors = validateDeployment(values);

      // Assert
      expect(errors).toEqual({
        desiredCount: 'Enter a whole number.',
        minimumHealthyPercent: null,
        maximumPercent: 'Max running tasks must be at least Min running tasks.',
      });
    });

    it('should refuse percents above 1000', () => {
      // Act
      const errors = validateDeployment({ ...DEFAULT_DEPLOYMENT, maximumPercent: '1001' });

      // Assert
      expect(errors.maximumPercent).toBe('Enter a number up to 1000.');
    });
  });

  describe('conversions', () => {
    it('should send numbers and the circuit breaker', () => {
      // Act and Assert
      expect(toDeploymentInput({ ...DEFAULT_DEPLOYMENT, rollback: false })).toEqual({
        minimumHealthyPercent: 100,
        maximumPercent: 200,
        circuitBreaker: { enable: true, rollback: false },
      });
    });

    it('should read the stored settings, with the defaults for missing percents', () => {
      // Act
      const values = fromDeploymentSettings(3, {
        minimumHealthyPercent: null,
        maximumPercent: 150,
        circuitBreaker: { enable: false, rollback: false },
        strategy: 'ROLLING',
      });

      // Assert
      expect(values).toEqual({
        desiredCount: '3',
        minimumHealthyPercent: '100',
        maximumPercent: '150',
        circuitBreaker: false,
        rollback: false,
      });
    });
  });
});
