import { describe, expect, it } from 'vitest';

import {
  formatEndpointType,
  formatPolicy,
  isEndpointChanging,
  isEndpointGone,
  isFullAccessPolicy,
} from './endpoint-format';
import { createEndpoint, FULL_ACCESS_POLICY } from './endpoint-test-data';

describe('formatEndpointType', () => {
  it('should name the known types and keep an unknown one as it is', () => {
    expect(formatEndpointType('GatewayLoadBalancer')).toBe('Gateway Load Balancer');
    expect(formatEndpointType('Resource')).toBe('Resource');
    expect(formatEndpointType(null)).toBe('-');
  });
});

describe('endpoint states', () => {
  it('should poll while an endpoint changes', () => {
    expect(isEndpointChanging(createEndpoint({ state: 'pending' }))).toBe(true);
    expect(isEndpointChanging(createEndpoint({ state: 'update-in-progress' }))).toBe(true);
    expect(isEndpointChanging(createEndpoint({ state: 'pendingAcceptance' }))).toBe(false);
    expect(isEndpointChanging(createEndpoint())).toBe(false);
  });

  it('should treat a deleted Instance Connect endpoint as gone', () => {
    expect(isEndpointGone(createEndpoint({ state: 'delete-complete' }))).toBe(true);
    expect(isEndpointGone(createEndpoint({ state: 'create-complete' }))).toBe(false);
  });
});

describe('isFullAccessPolicy', () => {
  it('should accept the policy an endpoint starts with', () => {
    expect(isFullAccessPolicy(FULL_ACCESS_POLICY)).toBe(true);
    expect(isFullAccessPolicy(null)).toBe(true);
  });

  it('should refuse a narrower policy and text that is no policy', () => {
    const statement = { Effect: 'Allow', Principal: '*', Action: '*', Resource: '*' };
    const policies = [
      { Statement: [{ ...statement, Action: 's3:GetObject' }] },
      { Statement: [{ ...statement, Condition: {} }] },
      { Statement: [statement, statement] },
      {},
    ];

    expect(policies.map((policy) => isFullAccessPolicy(JSON.stringify(policy)))).toEqual([
      false,
      false,
      false,
      false,
    ]);
    expect(isFullAccessPolicy('not json')).toBe(false);
  });
});

describe('formatPolicy', () => {
  it('should indent JSON and keep other text', () => {
    expect(formatPolicy('{"a":1}')).toBe('{\n  "a": 1\n}');
    expect(formatPolicy('{')).toBe('{');
  });
});
