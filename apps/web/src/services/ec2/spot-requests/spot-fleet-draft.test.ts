import { describe, expect, it } from 'vitest';

import { createInstanceType } from '../instances/instances-test-data';
import { emptyTemplateData } from '../launch/launch-test-data';
import { image } from '../volumes/ebs-test-data';
import {
  EMPTY_SPOT_FLEET_DRAFT,
  toSpotFleetInput,
  toSpotPools,
  validateSpotFleet,
  type SpotFleetContext,
  type SpotFleetDraft,
} from './spot-fleet-draft';
import { FLEET_TEMPLATE_ID } from './spot-requests-test-data';

const SUBNET_A = 'subnet-0000000000000000a';
const SUBNET_B = 'subnet-0000000000000000b';
const GROUP_ID = 'sg-0000000000000000a';

function createContext(overrides: Partial<SpotFleetContext> = {}): SpotFleetContext {
  return {
    template: {
      launchTemplateId: FLEET_TEMPLATE_ID,
      version: '2',
      data: emptyTemplateData({ imageId: 'ami-0000000000000000a', instanceType: 'm5.large' }),
    },
    types: [
      createInstanceType('m5.large', { vcpus: 2 }),
      createInstanceType('m5.xlarge', { vcpus: 4 }),
    ],
    isDefaultVpc: true,
    now: new Date('2026-12-01T00:00:00.000Z'),
    ...overrides,
  };
}

function createDraft(overrides: Partial<SpotFleetDraft> = {}): SpotFleetDraft {
  return { ...EMPTY_SPOT_FLEET_DRAFT, mode: 'template', ...overrides };
}

const MANUAL: Partial<SpotFleetDraft> = {
  mode: 'manual',
  image: image(),
  securityGroupIds: [GROUP_ID],
  instanceTypes: ['m5.large'],
};

function errorsOf(draft: Partial<SpotFleetDraft>, context: Partial<SpotFleetContext> = {}) {
  const errors = validateSpotFleet(createDraft(draft), createContext(context));
  return Object.fromEntries(Object.entries(errors).filter(([, error]) => error));
}

describe('spot fleet draft', () => {
  describe('toSpotPools', () => {
    it('should leave the pool to the launch template without a choice', () => {
      expect(toSpotPools(createDraft(), createContext())).toEqual([
        { instanceType: undefined, subnetId: undefined, weight: undefined },
      ]);
    });

    it('should combine every instance type with every subnet', () => {
      const pools = toSpotPools(
        createDraft({
          instanceTypes: ['m5.large', 'm5.xlarge'],
          subnetIds: [SUBNET_A, SUBNET_B],
        }),
        createContext(),
      );

      expect(pools.map((pool) => [pool.instanceType, pool.subnetId])).toEqual([
        ['m5.large', SUBNET_A],
        ['m5.large', SUBNET_B],
        ['m5.xlarge', SUBNET_A],
        ['m5.xlarge', SUBNET_B],
      ]);
    });

    it('should weigh each type by its vCPUs when the capacity counts vCPUs', () => {
      const pools = toSpotPools(
        createDraft({ inVcpus: true, instanceTypes: ['m5.large', 'm5.xlarge'] }),
        createContext(),
      );

      expect(pools.map((pool) => pool.weight)).toEqual([2, 4]);
    });

    it('should weigh the type of the launch template when no other type is chosen', () => {
      expect(toSpotPools(createDraft({ inVcpus: true }), createContext())).toEqual([
        { instanceType: 'm5.large', subnetId: undefined, weight: 2 },
      ]);
    });
  });

  describe('validateSpotFleet', () => {
    it('should accept a launch template that names an AMI and a type', () => {
      expect(errorsOf({})).toEqual({});
    });

    it('should ask for a launch template', () => {
      expect(errorsOf({}, { template: null })).toEqual({
        template: 'Select a launch template and a version.',
        instanceTypes: 'Select at least one instance type.',
      });
    });

    it('should refuse a launch template without an AMI', () => {
      const template = {
        launchTemplateId: FLEET_TEMPLATE_ID,
        version: '2',
        data: emptyTemplateData({ instanceType: 'm5.large' }),
      };

      expect(errorsOf({}, { template })).toEqual({
        template: 'The version of the launch template has no AMI. Select another one.',
      });
    });

    it('should ask for what a manual request needs', () => {
      expect(errorsOf({ mode: 'manual' })).toEqual({
        image: 'Select an AMI.',
        securityGroups: 'Select at least one security group.',
        instanceTypes: 'Select at least one instance type.',
      });
    });

    it('should ask for a subnet only outside the default VPC', () => {
      expect(errorsOf(MANUAL)).toEqual({});
      expect(errorsOf(MANUAL, { isDefaultVpc: false })).toEqual({
        subnets:
          'Select at least one Availability Zone. Only the default VPC has a default subnet.',
      });
    });

    it('should accept an empty fleet only when it maintains its capacity', () => {
      expect(errorsOf({ targetCapacity: '0', maintain: true })).toEqual({});
      expect(errorsOf({ targetCapacity: '0' })).toHaveProperty('targetCapacity');
      expect(errorsOf({ targetCapacity: '1.5' })).toHaveProperty('targetCapacity');
      expect(errorsOf({ targetCapacity: '10001' })).toHaveProperty('targetCapacity');
    });

    it('should check the maximum cost only when one is set', () => {
      expect(errorsOf({ maxTotalPrice: 'free' })).toEqual({});
      expect(errorsOf({ limitsCost: true, maxTotalPrice: '0' })).toHaveProperty('maxTotalPrice');
      expect(errorsOf({ limitsCost: true, maxTotalPrice: '1.25' })).toEqual({});
    });

    it('should refuse an end in the past or without a time', () => {
      expect(errorsOf({ validUntil: { date: '2026-11-30', time: '10:00' } })).toEqual({
        validUntil: 'Enter a time in the future.',
      });
      expect(errorsOf({ validUntil: { date: '2026-12-30', time: '' } })).toEqual({
        validUntil: 'Enter a date and a time, or leave both empty.',
      });
    });
  });

  describe('toSpotFleetInput', () => {
    it('should send the launch template without the manual settings', () => {
      const input = toSpotFleetInput(createDraft({ image: image() }), createContext());

      expect(input).toMatchObject({
        launchTemplate: { launchTemplateId: FLEET_TEMPLATE_ID, version: '2' },
        targetCapacity: 1,
        maintain: false,
        allocationStrategy: 'priceCapacityOptimized',
      });
      expect(input.launchParameters).toBeUndefined();
    });

    it('should send the manual settings without the launch template', () => {
      const input = toSpotFleetInput(
        createDraft({ ...MANUAL, userData: 'echo hello', detailedMonitoring: true }),
        createContext(),
      );

      expect(input.launchTemplate).toBeUndefined();
      expect(input.launchParameters).toEqual({
        imageId: image().imageId,
        keyName: undefined,
        securityGroupIds: [GROUP_ID],
        ebsOptimized: false,
        detailedMonitoring: true,
        userData: 'ZWNobyBoZWxsbw==',
      });
    });

    it('should drop the end and the cost that the form no longer shows', () => {
      const input = toSpotFleetInput(
        createDraft({ terminateOnExpiry: true, maxTotalPrice: '5' }),
        createContext(),
      );

      expect(input.validUntil).toBeUndefined();
      expect(input.terminateOnExpiry).toBe(false);
      expect(input.maxTotalPrice).toBeUndefined();
    });

    it('should send the end in UTC', () => {
      const input = toSpotFleetInput(
        createDraft({
          validUntil: { date: '2026-12-30', time: '10:00' },
          terminateOnExpiry: true,
        }),
        createContext(),
      );

      expect(input.validUntil).toBe('2026-12-30T10:00:00Z');
      expect(input.terminateOnExpiry).toBe(true);
    });
  });
});
