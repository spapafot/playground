import { describe, expect, it } from 'vitest';

import { createInstanceType } from '../instances/instances-test-data';
import type { InstanceTypeSummary } from '../shared/ec2-shared-types';
import {
  canRelease,
  hostFamilies,
  hostTypesOfFamily,
  isReleased,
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

  it('should release only a host that is empty and not released yet', () => {
    const instances = [{ instanceId: 'i-0a', instanceType: 'm5.large' }];

    expect(canRelease(createHost())).toBe(true);
    expect(canRelease(createHost({ instances }))).toBe(false);
    expect(canRelease(createHost({ state: 'released' }))).toBe(false);
    expect(isReleased(createHost({ state: 'released-permanent-failure' }))).toBe(true);
  });
});
