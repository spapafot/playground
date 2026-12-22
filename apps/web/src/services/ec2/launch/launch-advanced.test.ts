import { describe, expect, it } from 'vitest';

import { createInstanceType } from '../instances/instances-test-data';
import {
  EMPTY_ADVANCED_DRAFT,
  EMPTY_SPOT_DRAFT,
  advancedDraftFrom,
  advancedSettingsOf,
  defaultCpuCounts,
  fitAdvancedDraft,
  validateSpotDraft,
  withSpotRequestType,
  type AdvancedDraft,
} from './launch-advanced';
import { emptyTemplateData } from './launch-test-data';

const NOW = new Date('2026-12-22T10:00:00.000Z');

const FULL_DRAFT: AdvancedDraft = {
  hostnameType: 'resource-name',
  resourceNameDnsARecord: true,
  resourceNameDnsAaaaRecord: false,
  autoRecovery: 'disabled',
  stopProtection: true,
  cpuCredits: 'standard',
  ebsOptimized: true,
  bandwidthWeighting: 'vpc-1',
  spot: {
    maxPrice: '0.05',
    requestType: 'persistent',
    validUntil: { date: '2027-01-01', time: '00:00:00' },
    interruptionBehavior: 'stop',
  },
  nitroEnclave: true,
  cpuCounts: { coreCount: 1, threadsPerCore: 1 },
  nestedVirtualization: 'enabled',
  amdSevSnp: null,
};

describe('launch-advanced', () => {
  describe('advancedSettingsOf', () => {
    it('should send nothing for an untouched form', () => {
      // Act
      const settings = advancedSettingsOf(EMPTY_ADVANCED_DRAFT);

      // Assert
      expect(Object.values(settings).every((value) => value === undefined)).toBe(true);
    });

    it('should send what was chosen', () => {
      // Act
      const settings = advancedSettingsOf(FULL_DRAFT);

      // Assert
      expect(settings).toEqual({
        hostnameOptions: {
          hostnameType: 'resource-name',
          resourceNameDnsARecord: true,
          resourceNameDnsAaaaRecord: false,
        },
        autoRecovery: 'disabled',
        stopProtection: true,
        cpuCredits: 'standard',
        ebsOptimized: true,
        bandwidthWeighting: 'vpc-1',
        spot: {
          maxPrice: '0.05',
          requestType: 'persistent',
          validUntil: '2027-01-01T00:00:00Z',
          interruptionBehavior: 'stop',
        },
        nitroEnclave: true,
        cpuOptions: { coreCount: 1, threadsPerCore: 1, nestedVirtualization: 'enabled' },
      });
    });

    it('should send Spot without options when none is customized', () => {
      // Act
      const settings = advancedSettingsOf({ ...EMPTY_ADVANCED_DRAFT, spot: EMPTY_SPOT_DRAFT });

      // Assert
      expect(settings.spot).toEqual({});
    });
  });

  describe('advancedDraftFrom', () => {
    it('should fill the form from a template version', () => {
      // Act
      const draft = advancedDraftFrom(
        emptyTemplateData({
          hostnameOptions: {
            hostnameType: 'resource-name',
            resourceNameDnsARecord: true,
            resourceNameDnsAaaaRecord: false,
          },
          autoRecovery: 'disabled',
          stopProtection: true,
          creditSpecification: 'standard',
          ebsOptimized: true,
          bandwidthWeighting: 'vpc-1',
          instanceMarketType: 'spot',
          spotOptions: {
            maxPrice: '0.05',
            requestType: 'persistent',
            validUntil: '2027-01-01T00:00:00.000Z',
            interruptionBehavior: 'stop',
          },
          nitroEnclave: true,
          cpuOptions: {
            coreCount: 1,
            threadsPerCore: 1,
            nestedVirtualization: 'enabled',
            amdSevSnp: null,
          },
        }),
      );

      // Assert
      expect(draft).toEqual(FULL_DRAFT);
    });
  });

  describe('fitAdvancedDraft', () => {
    it('should drop what the new instance type does not support and keep the rest', () => {
      // Arrange
      const plainType = createInstanceType('m5.large');
      plainType.details.burstablePerformanceSupport = false;

      // Act
      const draft = fitAdvancedDraft(FULL_DRAFT, plainType);

      // Assert
      expect(draft).toEqual({
        ...FULL_DRAFT,
        cpuCredits: null,
        ebsOptimized: null,
        bandwidthWeighting: null,
        nitroEnclave: null,
        cpuCounts: null,
        nestedVirtualization: null,
      });
    });

    it('should keep every choice but the CPU counts when a template leaves out the type', () => {
      // Act
      const draft = fitAdvancedDraft(FULL_DRAFT, undefined);

      // Assert
      expect(draft).toEqual({ ...FULL_DRAFT, cpuCounts: null });
    });
  });

  describe('defaultCpuCounts', () => {
    it('should start from the default cores and threads of the type', () => {
      // Act
      const counts = defaultCpuCounts(createInstanceType('t3.micro'));

      // Assert
      expect(counts).toEqual({ coreCount: 1, threadsPerCore: 2 });
    });
  });

  describe('withSpotRequestType', () => {
    it('should drop what only a persistent request can have', () => {
      // Act
      const spot = withSpotRequestType(FULL_DRAFT.spot!, 'one-time');

      // Assert
      expect(spot).toEqual({
        maxPrice: '0.05',
        requestType: 'one-time',
        validUntil: { date: '', time: '' },
        interruptionBehavior: null,
      });
    });
  });

  describe('validateSpotDraft', () => {
    it('should refuse a price that is not one and a date that is incomplete or past', () => {
      // Arrange
      const past = { date: '2026-12-22', time: '09:59:59' };

      // Act
      const badPrice = validateSpotDraft({ ...EMPTY_SPOT_DRAFT, maxPrice: '0' }, NOW);
      const noTime = validateSpotDraft(
        { ...EMPTY_SPOT_DRAFT, validUntil: { date: '2027-01-01', time: '' } },
        NOW,
      );
      const tooLate = validateSpotDraft({ ...EMPTY_SPOT_DRAFT, validUntil: past }, NOW);

      // Assert
      expect(badPrice).toEqual({ maxPrice: 'Enter a price in dollars above 0, such as 0.05.' });
      expect(noTime).toEqual({ validUntil: 'Enter a date and a time.' });
      expect(tooLate).toEqual({ validUntil: 'Enter a time in the future.' });
      expect(validateSpotDraft(FULL_DRAFT.spot, NOW)).toBeUndefined();
    });
  });
});
