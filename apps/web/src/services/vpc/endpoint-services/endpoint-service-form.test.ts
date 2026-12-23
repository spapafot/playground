import { describe, expect, it } from 'vitest';

import {
  type EndpointServiceDraft,
  getAddressTypesError,
  getPrivateDnsError,
  NEW_ENDPOINT_SERVICE,
  toEndpointServiceSettings,
} from './endpoint-service-form';
import { GWLB_ARN, LOAD_BALANCERS, loadBalancer, NLB_ARN } from './endpoint-service-test-data';

function draft(overrides: Partial<EndpointServiceDraft> = {}): EndpointServiceDraft {
  return { ...NEW_ENDPOINT_SERVICE, loadBalancerArns: [NLB_ARN], ...overrides };
}

describe('getPrivateDnsError', () => {
  it.each(['service.example.com', 'a.b-c.example.co', 'EXAMPLE.COM', ' example.com '])(
    'should accept "%s"',
    (name) => {
      expect(getPrivateDnsError({ isEnabled: true, name })).toBeUndefined();
    },
  );

  it.each(['', 'localhost', 'not a name', '-a.example.com', 'example..com', 'example.c0m'])(
    'should refuse "%s"',
    (name) => {
      expect(getPrivateDnsError({ isEnabled: true, name })).toMatch(/^Enter a domain name/);
    },
  );

  it('should not ask for a name while the option is off', () => {
    expect(getPrivateDnsError({ isEnabled: false, name: '' })).toBeUndefined();
  });
});

describe('getAddressTypesError', () => {
  it('should ask for at least one type', () => {
    expect(getAddressTypesError([], LOAD_BALANCERS)).toBe('Select at least one IP address type.');
  });

  it('should refuse IPv6 when one of the load balancers has only IPv4', () => {
    const mixed = [loadBalancer({ ipAddressType: 'dualstack' }), loadBalancer()];
    expect(getAddressTypesError(['ipv4', 'ipv6'], mixed)).toMatch(/^IPv6 needs/);
  });

  it('should accept IPv6 on dualstack load balancers', () => {
    const dualstack = [loadBalancer({ ipAddressType: 'dualstack' })];
    expect(getAddressTypesError(['ipv6'], dualstack)).toBeUndefined();
  });
});

describe('toEndpointServiceSettings', () => {
  it('should send the private DNS name without spaces', () => {
    const settings = toEndpointServiceSettings(
      draft({ privateDns: { isEnabled: true, name: ' orders.example.com ' } }),
      LOAD_BALANCERS,
    );

    expect(settings).toEqual({
      loadBalancerArns: [NLB_ARN],
      acceptanceRequired: true,
      supportedIpAddressTypes: ['ipv4'],
      privateDnsName: 'orders.example.com',
    });
  });

  it('should ignore a private DNS name that was typed before Gateway was chosen', () => {
    const settings = toEndpointServiceSettings(
      draft({
        loadBalancerType: 'gateway',
        loadBalancerArns: [GWLB_ARN],
        privateDns: { isEnabled: true, name: 'not a name' },
      }),
      LOAD_BALANCERS,
    );

    expect(settings).not.toBeNull();
    expect(settings).not.toHaveProperty('privateDnsName');
  });

  it('should send nothing without a load balancer', () => {
    expect(toEndpointServiceSettings(draft({ loadBalancerArns: [] }), LOAD_BALANCERS)).toBeNull();
  });
});
