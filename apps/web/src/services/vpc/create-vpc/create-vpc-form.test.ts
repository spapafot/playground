import { describe, expect, it } from 'vitest';

import {
  DEFAULT_VPC_AND_MORE_VALUES,
  DUPLICATE_ZONE_ERROR,
  hasVpcAndMoreErrors,
  NAME_TAG_IN_TAGS_ERROR,
  SUBNET_OUTSIDE_VPC_ERROR,
  SUBNET_OVERLAP_ERROR,
  SUBNETS_DO_NOT_FIT_ERROR,
  subnetCidrs,
  toCreateVpcRequest,
  toWorkflowRequest,
  validateVpcAndMore,
  validateVpcOnly,
  type VpcAndMoreValues,
} from './create-vpc-form';

const ZONES = ['us-east-1a', 'us-east-1b', 'us-east-1c'];

function values(overrides: Partial<VpcAndMoreValues> = {}): VpcAndMoreValues {
  return { ...DEFAULT_VPC_AND_MORE_VALUES, ...overrides };
}

describe('subnetCidrs', () => {
  it('should follow the captured default layout for 10.0.0.0/16 and 2 AZs', () => {
    // Act
    const cidrs = subnetCidrs(values());

    // Assert
    expect(cidrs).toEqual({
      publicCidrs: ['10.0.0.0/20', '10.0.16.0/20'],
      privateCidrs: ['10.0.128.0/20', '10.0.144.0/20'],
      layoutFits: true,
    });
  });

  it('should keep an edited block and lay out the others', () => {
    // Act
    const cidrs = subnetCidrs(values({ subnetCidrOverrides: { 'private-2': '10.0.200.0/24' } }));

    // Assert
    expect(cidrs.privateCidrs).toEqual(['10.0.128.0/20', '10.0.200.0/24']);
  });

  it('should create two private subnets per AZ when asked', () => {
    // Act
    const cidrs = subnetCidrs(values({ azCount: 3, privateSubnetsPerAz: 2 }));

    // Assert
    expect(cidrs.publicCidrs).toHaveLength(3);
    expect(cidrs.privateCidrs).toHaveLength(6);
  });
});

describe('validateVpcAndMore', () => {
  it('should accept the default form', () => {
    // Act
    const errors = validateVpcAndMore(values(), ZONES);

    // Assert
    expect(hasVpcAndMoreErrors(errors)).toBe(false);
  });

  it('should report a subnet outside the VPC and one that overlaps another', () => {
    // Act
    const errors = validateVpcAndMore(
      values({
        subnetCidrOverrides: { 'public-2': '10.1.0.0/20', 'private-1': '10.0.0.0/24' },
      }),
      ZONES,
    );

    // Assert
    expect(errors.publicCidrs).toEqual([undefined, SUBNET_OUTSIDE_VPC_ERROR]);
    expect(errors.privateCidrs).toEqual([SUBNET_OVERLAP_ERROR, undefined]);
  });

  it('should report the same zone chosen for two AZs', () => {
    // Act
    const errors = validateVpcAndMore(values({ zoneChoices: [null, 'us-east-1a'] }), ZONES);

    // Assert
    expect(errors.zones).toEqual([undefined, DUPLICATE_ZONE_ERROR]);
  });

  it('should report subnets that do not fit in a small VPC', () => {
    // Act
    const errors = validateVpcAndMore(values({ cidrBlock: '10.0.0.0/28' }), ZONES);

    // Assert
    expect(errors.layout).toBe(SUBNETS_DO_NOT_FIT_ERROR);
  });

  it('should require a Name tag value while auto-generation is on', () => {
    // Act
    const errors = validateVpcAndMore(values({ namePrefix: '  ' }), ZONES);

    // Assert
    expect(errors.namePrefix).toBe('Enter a value for the Name tag.');
  });
});

describe('toWorkflowRequest', () => {
  it('should send the zones, the blocks and the generated name prefix', () => {
    // Act
    const request = toWorkflowRequest(
      values({ natGateways: 'zonal', tags: [{ key: ' team ', value: 'web' }] }),
      ZONES,
    );

    // Assert
    expect(request).toEqual({
      namePrefix: 'project',
      cidrBlock: '10.0.0.0/16',
      tenancy: 'default',
      encryptionControl: 'none',
      availabilityZones: ['us-east-1a', 'us-east-1b'],
      publicSubnetCidrs: ['10.0.0.0/20', '10.0.16.0/20'],
      privateSubnetCidrs: ['10.0.128.0/20', '10.0.144.0/20'],
      natGateways: 'zonal',
      vpcEndpoints: 's3-gateway',
      ipv6: 'none',
      egressOnlyInternetGateway: false,
      dnsHostnames: true,
      dnsResolution: true,
      tags: [{ key: 'team', value: 'web' }],
    });
  });

  it('should send no name prefix and no NAT gateways without names or public subnets', () => {
    // Act
    const request = toWorkflowRequest(
      values({ autoGenerateNames: false, publicSubnetsPerAz: 0, natGateways: 'zonal' }),
      ZONES,
    );

    // Assert
    expect(request).toMatchObject({ namePrefix: null, publicSubnetCidrs: [], natGateways: 'none' });
  });
});

describe('IPv6 of "VPC and more"', () => {
  it.each([
    [{ ipv6: 'amazon', egressOnlyInternetGateway: true }, true],
    [{ ipv6: 'none', egressOnlyInternetGateway: true }, false],
    [{ ipv6: 'amazon', egressOnlyInternetGateway: true, privateSubnetsPerAz: 0 }, false],
  ] as const)('should send the egress-only gateway of %o as %s', (overrides, expected) => {
    // Act
    const request = toWorkflowRequest(values(overrides), ZONES);

    // Assert
    expect(request.ipv6).toBe(overrides.ipv6);
    expect(request.egressOnlyInternetGateway).toBe(expected);
  });
});

describe('VPC only', () => {
  it('should refuse a Name tag among the tags', () => {
    // Act
    const errors = validateVpcOnly({
      name: 'app',
      cidrBlock: '10.0.0.0/16',
      ipv6: 'none',
      tenancy: 'default',
      encryptionControl: 'none',
      tags: [{ key: 'Name', value: 'other' }],
    });

    // Assert
    expect(errors.tags).toEqual([NAME_TAG_IN_TAGS_ERROR]);
  });

  it('should leave out an empty name and send the IPv6 choice as a flag', () => {
    // Act
    const request = toCreateVpcRequest({
      name: '  ',
      cidrBlock: ' 10.0.0.0/16 ',
      ipv6: 'amazon',
      tenancy: 'dedicated',
      encryptionControl: 'enforce',
      tags: [],
    });

    // Assert
    expect(request).toEqual({
      cidrBlock: '10.0.0.0/16',
      amazonProvidedIpv6CidrBlock: true,
      tenancy: 'dedicated',
      encryptionControl: 'enforce',
      tags: [],
    });
  });
});
