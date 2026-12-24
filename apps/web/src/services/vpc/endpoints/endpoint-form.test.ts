import { describe, expect, it } from 'vitest';

import { createSubnet, SUBNET_ID, VPC_ID } from '../subnets/subnet-test-data';
import { createVpcDetail } from '../vpcs/vpc-test-data';
import {
  EMPTY_ENDPOINT_DRAFT,
  type EndpointDraft,
  hasEndpointErrors,
  toCreateInput,
  validateEndpoint,
  validatePolicy,
} from './endpoint-form';
import { createService, GATEWAY_SERVICE, S3, SQS } from './endpoint-test-data';

const VPC = createVpcDetail({ vpcId: VPC_ID, dnsResolution: true, dnsHostnames: true });
const SUBNETS = [createSubnet()];
const NAME_AND_TAGS = { name: 'app', tags: [] };

function draft(overrides: Partial<EndpointDraft> = {}): EndpointDraft {
  return {
    ...EMPTY_ENDPOINT_DRAFT,
    service: createService(),
    vpcId: VPC_ID,
    subnets: [{ subnetId: SUBNET_ID, ipv4Address: '' }],
    ...overrides,
  };
}

describe('validateEndpoint', () => {
  it('should ask for the service and the VPC when nothing is chosen', () => {
    const errors = validateEndpoint(EMPTY_ENDPOINT_DRAFT, undefined, []);

    expect(errors).toMatchObject({ service: 'Choose a service.', vpcId: 'Choose a VPC.' });
    expect(hasEndpointErrors(errors)).toBe(true);
  });

  it('should accept an interface endpoint in one subnet', () => {
    expect(hasEndpointErrors(validateEndpoint(draft(), VPC, SUBNETS))).toBe(false);
  });

  it('should ask for a subnet unless the endpoint is a gateway', () => {
    const noSubnets = { subnets: [] };

    expect(validateEndpoint(draft(noSubnets), VPC, SUBNETS).subnets).toBe(
      'Choose at least one subnet.',
    );
    expect(
      validateEndpoint(draft({ ...noSubnets, category: 'instance-connect' }), VPC, SUBNETS).subnets,
    ).toBe('Choose a subnet.');
    expect(
      hasEndpointErrors(
        validateEndpoint(draft({ ...noSubnets, service: GATEWAY_SERVICE }), VPC, SUBNETS),
      ),
    ).toBe(false);
  });

  it('should refuse an address outside its subnet', () => {
    const errors = validateEndpoint(
      draft({ subnets: [{ subnetId: SUBNET_ID, ipv4Address: '10.9.0.1' }] }),
      VPC,
      SUBNETS,
    );

    expect(errors.ipv4Addresses[SUBNET_ID]).toBeDefined();
    expect(hasEndpointErrors(errors)).toBe(true);
  });

  it('should refuse IPv6 addresses when a subnet has no IPv6 block', () => {
    const errors = validateEndpoint(draft({ ipAddressType: 'dualstack' }), VPC, SUBNETS);

    expect(errors.ipAddressType).toBe(`The subnet ${SUBNET_ID} has no IPv6 CIDR block.`);
  });

  it('should refuse private DNS names when the VPC has DNS hostnames off', () => {
    const vpc = { ...VPC, dnsHostnames: false };

    expect(validateEndpoint(draft(), vpc, SUBNETS).privateDns).toMatch(/Turn on DNS resolution/);
    expect(
      validateEndpoint(draft({ privateDnsEnabled: false }), vpc, SUBNETS).privateDns,
    ).toBeUndefined();
  });

  it('should ignore a broken policy when the service takes none', () => {
    const policy = { isCustom: true, text: '{' };
    const service = createService({ supportsPolicy: false });

    expect(validateEndpoint(draft({ policy }), VPC, SUBNETS).policy).toBeDefined();
    expect(validateEndpoint(draft({ policy, service }), VPC, SUBNETS).policy).toBeUndefined();
  });
});

describe('validatePolicy', () => {
  it('should check the text only for a custom policy', () => {
    expect(validatePolicy({ isCustom: false, text: '' })).toBeUndefined();
    expect(validatePolicy({ isCustom: true, text: ' ' })).toBe('Enter a policy.');
    expect(validatePolicy({ isCustom: true, text: '{}' })).toBeUndefined();
  });

  it.each(['[]', '42', 'null', '"text"'])('should refuse the JSON value %s', (text) => {
    expect(validatePolicy({ isCustom: true, text })).toBe('Enter a JSON object.');
  });
});

describe('toCreateInput', () => {
  it('should send the subnets, groups and DNS choice of an interface endpoint', () => {
    const input = toCreateInput(
      draft({
        subnets: [
          { subnetId: SUBNET_ID, ipv4Address: ' 10.0.1.9 ' },
          { subnetId: 'subnet-0b', ipv4Address: '' },
        ],
        securityGroupIds: ['sg-0web'],
      }),
      NAME_AND_TAGS,
    );

    expect(input).toEqual({
      type: 'Interface',
      ...NAME_AND_TAGS,
      vpcId: VPC_ID,
      serviceName: SQS,
      subnets: [
        { subnetId: SUBNET_ID, ipv4Address: '10.0.1.9' },
        { subnetId: 'subnet-0b', ipv4Address: undefined },
      ],
      securityGroupIds: ['sg-0web'],
      privateDnsEnabled: true,
      ipAddressType: 'ipv4',
      policyDocument: undefined,
    });
  });

  it('should drop a typed IPv4 address when the endpoint has only IPv6 addresses', () => {
    const ipv6Draft = draft({
      ipAddressType: 'ipv6',
      subnets: [{ subnetId: SUBNET_ID, ipv4Address: '10.0.1.9' }],
    });

    expect(toCreateInput(ipv6Draft, NAME_AND_TAGS)).toMatchObject({
      subnets: [{ subnetId: SUBNET_ID, ipv4Address: undefined }],
    });
  });

  it('should leave private DNS off when the service has no private name', () => {
    const input = toCreateInput(
      draft({ service: createService({ hasPrivateDnsName: false }) }),
      NAME_AND_TAGS,
    );

    expect(input).toMatchObject({ privateDnsEnabled: false });
  });

  it('should send only the route tables and the policy of a gateway endpoint', () => {
    const input = toCreateInput(
      draft({
        service: GATEWAY_SERVICE,
        routeTableIds: ['rtb-0a'],
        policy: { isCustom: true, text: '{}' },
      }),
      NAME_AND_TAGS,
    );

    expect(input).toEqual({
      type: 'Gateway',
      ...NAME_AND_TAGS,
      vpcId: VPC_ID,
      serviceName: S3,
      routeTableIds: ['rtb-0a'],
      policyDocument: '{}',
    });
  });

  it('should send one subnet for the types that have a single one', () => {
    const loadBalancer = createService({ serviceType: 'GatewayLoadBalancer' });

    expect(toCreateInput(draft({ service: loadBalancer }), NAME_AND_TAGS)).toMatchObject({
      type: 'GatewayLoadBalancer',
      subnetId: SUBNET_ID,
    });
    expect(
      toCreateInput(
        draft({ category: 'instance-connect', service: null, preserveClientIp: true }),
        NAME_AND_TAGS,
      ),
    ).toEqual({
      type: 'InstanceConnect',
      ...NAME_AND_TAGS,
      subnetId: SUBNET_ID,
      securityGroupIds: [],
      preserveClientIp: true,
      ipAddressType: 'ipv4',
    });
  });
});
