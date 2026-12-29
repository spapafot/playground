import { describe, expect, it } from 'vitest';

import { createReservation, RESERVATION_ID } from '../capacity-reservations/reservations-test-data';
import { createInstanceType } from '../instances/instances-test-data';
import {
  EMPTY_ADVANCED_DRAFT,
  EMPTY_SPOT_DRAFT,
  acceptsDefaultCpuCounts,
  advancedDraftFrom,
  advancedSettingsOf,
  defaultCpuCounts,
  fitAdvancedDraft,
  initialCpuCounts,
  reservationNeedsOf,
  validateReservation,
  validateSpotDraft,
  withPurchasingOption,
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
  reservedMarket: null,
  reservationChoice: null,
  capacityReservationId: null,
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

  describe('Capacity Reservations', () => {
    const TARGET: AdvancedDraft = {
      ...EMPTY_ADVANCED_DRAFT,
      reservationChoice: 'target',
      capacityReservationId: RESERVATION_ID,
    };

    function reservationError(
      draft: AdvancedDraft,
      overrides: Partial<Parameters<typeof validateReservation>[1]> = {},
    ): string | undefined {
      return validateReservation(draft, {
        reservations: [createReservation()],
        needs: reservationNeedsOf({ ...draft, instanceType: 't3.micro' }, 'Linux/UNIX'),
        subnetZone: 'us-east-1a',
        tenancy: null,
        isLaunch: true,
        ...overrides,
      });
    }

    it('should send the preference or the reservation, and the purchasing option', () => {
      const open = advancedSettingsOf({ ...EMPTY_ADVANCED_DRAFT, reservationChoice: 'open' });
      const block = advancedSettingsOf({ ...TARGET, reservedMarket: 'capacity-block' });

      expect(open.capacityReservation).toEqual({ preference: 'open' });
      expect(block).toMatchObject({
        reservedMarket: 'capacity-block',
        capacityReservation: { capacityReservationId: RESERVATION_ID },
      });
    });

    it('should fill the form from a template that runs in a Capacity Block', () => {
      const draft = advancedDraftFrom(
        emptyTemplateData({
          instanceMarketType: 'capacity-block',
          capacityReservationId: RESERVATION_ID,
        }),
      );

      expect(draft).toEqual({ ...TARGET, reservedMarket: 'capacity-block' });
    });

    it('should forget the reservation with the type, and Capacity Blocks it is not sold as', () => {
      const block: AdvancedDraft = { ...TARGET, reservedMarket: 'capacity-block' };

      expect(fitAdvancedDraft(block, createInstanceType('p5.48xlarge'))).toMatchObject({
        reservedMarket: 'capacity-block',
        reservationChoice: 'target',
        capacityReservationId: null,
      });
      expect(fitAdvancedDraft(block, createInstanceType('m5.large'))).toMatchObject({
        reservedMarket: null,
        reservationChoice: null,
      });
    });

    it('should accept a matching reservation and any choice that names none', () => {
      expect(reservationError(TARGET)).toBeUndefined();
      expect(
        reservationError({ ...EMPTY_ADVANCED_DRAFT, reservationChoice: 'none' }),
      ).toBeUndefined();
    });

    it('should name what does not fit, because EC2 only answers that capacity is missing', () => {
      const message = 'The Capacity Reservation cannot hold this instance. Select another one.';
      const full = createReservation({ availableInstanceCount: 0 });

      expect(reservationError({ ...TARGET, capacityReservationId: null })).toBe(
        'Select a Capacity Reservation.',
      );
      expect(reservationError(TARGET, { reservations: [full] })).toBe(message);
      expect(reservationError({ ...TARGET, reservedMarket: 'capacity-block' })).toBe(message);
      expect(reservationError(TARGET, { subnetZone: 'us-east-1b' })).toBe(
        'The Capacity Reservation is in us-east-1a. Select a subnet in that zone.',
      );
      expect(reservationError(TARGET, { tenancy: 'dedicated' })).toBe(
        'The Capacity Reservation needs the tenancy Shared.',
      );
    });

    it('should need the reservation of a reserved purchasing option only at launch', () => {
      const draft: AdvancedDraft = {
        ...EMPTY_ADVANCED_DRAFT,
        ...withPurchasingOption('interruptible-capacity-reservation'),
        reservationChoice: null,
      };

      expect(reservationError(draft)).toBe('Select a Capacity Reservation.');
      expect(reservationError(draft, { isLaunch: false })).toBeUndefined();
    });
  });

  describe('initialCpuCounts', () => {
    const type = createInstanceType('r8a.2xlarge');
    const withCores = (cores: number, validCores: number[]) => ({
      ...type,
      details: { ...type.details, cores, threadsPerCore: 1 },
      launchSupport: { ...type.launchSupport, validCores },
    });

    it('should start from the most cores that are accepted when the default is refused', () => {
      expect(acceptsDefaultCpuCounts(withCores(8, [1, 2, 3, 4]))).toBe(false);
      expect(initialCpuCounts(withCores(8, [1, 2, 3, 4]))).toEqual({
        coreCount: 4,
        threadsPerCore: 1,
      });
    });

    it('should start from the default otherwise, also for a type without a choice', () => {
      expect(initialCpuCounts(withCores(4, [2, 4])).coreCount).toBe(4);
      expect(acceptsDefaultCpuCounts(withCores(1, []))).toBe(true);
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
