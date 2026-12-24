import { describe, expect, it } from 'vitest';

import { createInstanceType } from '../instances/instances-test-data';
import type { InstanceTypeSummary } from '../shared/ec2-shared-types';
import {
  canHoldInstance,
  canRelease,
  hostFamilies,
  hostTypesOfFamily,
  isReleased,
  roomFor,
  supportsMultipleTypes,
  vcpuUtilizationText,
  zonesOf,
} from './dedicated-host-rules';
import { createHost } from './dedicated-hosts-test-data';

function hostType(
  instanceType: string,
  details: Partial<InstanceTypeSummary['details']> = {},
  zones = ['us-east-1a'],
): InstanceTypeSummary {
  const type = createInstanceType(instanceType, { availabilityZones: zones });
  return { ...type, details: { ...type.details, ...details } };
}

describe('dedicated host rules', () => {
  it('should offer only the families and types that run on a Dedicated Host', () => {
    const types = [
      hostType('m10.large'),
      hostType('m5.large'),
      hostType('m5.xlarge', { dedicatedHostSupport: false }),
      hostType('t2.micro', { dedicatedHostSupport: false }),
    ];

    expect(hostFamilies(types)).toEqual(['m5', 'm10']);
    expect(hostTypesOfFamily(types, 'm5').map((type) => type.instanceType)).toEqual(['m5.large']);
  });

  it('should allow several types only in a Nitro family with more than one type', () => {
    const large = hostType('m5.large');
    const metal = hostType('m5.metal', { hypervisor: null });
    const xen = [hostType('m4.large', { hypervisor: 'xen' }), hostType('m4.xlarge')];

    expect(supportsMultipleTypes([large, metal])).toBe(true);
    expect(supportsMultipleTypes([large])).toBe(false);
    expect(supportsMultipleTypes(xen)).toBe(false);
    expect(supportsMultipleTypes([])).toBe(false);
  });

  it('should list each zone of the types once', () => {
    const types = [
      hostType('m5.large', {}, ['us-east-1b', 'us-east-1a']),
      hostType('m5.xlarge', {}, ['us-east-1b', 'us-east-1c']),
    ];

    expect(zonesOf(types)).toEqual(['us-east-1a', 'us-east-1b', 'us-east-1c']);
  });

  it('should describe the used vCPUs', () => {
    expect(vcpuUtilizationText(createHost({ availableVcpus: 94 }))).toBe('2 of 96 (2%)');
    expect(vcpuUtilizationText(createHost({ totalVcpus: null }))).toBeNull();
  });

  it('should hold an instance of its type while there is room, in its own zone', () => {
    const host = createHost();
    const needs = { instanceType: 'm5.large', availabilityZone: 'us-east-1a' };
    const full = createHost({ capacity: [{ instanceType: 'm5.large', available: 0, total: 48 }] });

    expect(canHoldInstance(host, needs)).toBe(true);
    expect(canHoldInstance(host, { instanceType: null, availabilityZone: null })).toBe(true);
    expect(canHoldInstance(host, { ...needs, instanceType: 'm5.xlarge' })).toBe(false);
    expect(canHoldInstance(host, { ...needs, availabilityZone: 'us-east-1b' })).toBe(false);
    expect(canHoldInstance(full, needs)).toBe(false);
    expect(canHoldInstance(createHost({ state: 'released' }), needs)).toBe(false);
    expect(roomFor(host, 'm5.large')).toBe(48);
    expect(roomFor(host, 't3.micro')).toBe(0);
  });

  it('should release only a host that is empty and not released yet', () => {
    const instances = [{ instanceId: 'i-0a', instanceType: 'm5.large' }];

    expect(canRelease(createHost())).toBe(true);
    expect(canRelease(createHost({ instances }))).toBe(false);
    expect(canRelease(createHost({ state: 'released' }))).toBe(false);
    expect(isReleased(createHost({ state: 'released-permanent-failure' }))).toBe(true);
  });
});
