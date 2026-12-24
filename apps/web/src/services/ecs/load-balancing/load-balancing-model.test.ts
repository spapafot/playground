import { describe, expect, it } from 'vitest';

import {
  createLoadBalancer,
  createTargetGroup,
} from '../../ec2/load-balancers/load-balancing-test-data';
import type { SecurityGroupRule } from '../../ec2/security-groups/security-group-types';
import {
  admitsPort,
  changeLoadBalancing,
  DEFAULT_LOAD_BALANCING,
  matchingTargetGroups,
  oneSubnetPerZone,
  toContainerPortOptions,
  toLoadBalancingInput,
  validateLoadBalancing,
  type LoadBalancingLookups,
  type LoadBalancingValues,
} from './load-balancing-model';

const VPC_ID = 'vpc-00000000000000001';
const LOOKUPS: LoadBalancingLookups = {
  containerPorts: [
    { value: 'web:80', label: 'web 80:80', containerName: 'web', containerPort: 80 },
  ],
  loadBalancers: [],
  targetGroups: [],
  listeners: [],
  rules: [],
  vpcId: VPC_ID,
  loadBalancerSubnetIds: ['subnet-1', 'subnet-2'],
  securityGroupIds: ['sg-1'],
};
const NEW_VALUES: LoadBalancingValues = {
  ...DEFAULT_LOAD_BALANCING,
  enabled: true,
  containerPort: 'web:80',
  newLoadBalancerName: 'front',
  newTargetGroupName: 'web',
};
const EXISTING_LISTENER: LoadBalancingValues = {
  ...NEW_VALUES,
  loadBalancerMode: 'existing',
  loadBalancerName: 'front',
  listenerMode: 'existing',
  listenerId: '2222',
};

function usedBy(name: string) {
  return { arn: `arn:${name}`, name, type: 'application' };
}

function rule(overrides: Partial<SecurityGroupRule>): SecurityGroupRule {
  return {
    ruleId: 'sgr-1',
    name: null,
    ipProtocol: 'tcp',
    fromPort: 80,
    toPort: 80,
    cidrIpv4: '0.0.0.0/0',
    cidrIpv6: null,
    prefixListId: null,
    referencedGroupId: null,
    referencedGroupName: null,
    description: null,
    tags: [],
    ...overrides,
  };
}

function definedErrors(values: LoadBalancingValues, lookups: Partial<LoadBalancingLookups> = {}) {
  const errors = validateLoadBalancing(values, { ...LOOKUPS, ...lookups });
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message !== undefined));
}

describe('load balancing form model', () => {
  it('should offer every TCP container port and leave UDP ports out', () => {
    // Act
    const options = toContainerPortOptions([
      {
        name: 'web',
        portMappings: [{ containerPort: 80 }, { containerPort: 53, protocol: 'udp' }],
      },
      { name: 'admin', portMappings: [{ containerPort: 8080, protocol: 'tcp' }] },
      { name: 'worker' },
    ]);

    // Assert
    expect(options.map((option) => option.label)).toEqual(['web 80:80', 'admin 8080:8080']);
  });

  it('should choose one subnet in each Availability Zone', () => {
    // Arrange
    const subnets = [
      ['subnet-1', 'us-east-1a'],
      ['subnet-2', 'us-east-1a'],
      ['subnet-3', 'us-east-1b'],
      ['subnet-4', 'us-east-1c'],
    ].map(([subnetId = '', availabilityZone = '']) => ({
      subnetId,
      availabilityZone,
      name: null,
      vpcId: VPC_ID,
      availabilityZoneId: null,
      cidrBlock: null,
      availableIpAddressCount: null,
      defaultForAz: false,
      mapPublicIpOnLaunch: false,
      state: null,
    }));

    // Act
    const chosen = oneSubnetPerZone(subnets, ['subnet-1', 'subnet-2', 'subnet-3']);

    // Assert
    expect(chosen).toEqual(['subnet-1', 'subnet-3']);
  });

  it('should accept a new load balancer, listener and target group', () => {
    expect(definedErrors(NEW_VALUES)).toEqual({});
    expect(toLoadBalancingInput(NEW_VALUES, LOOKUPS)).toEqual({
      type: 'application',
      containerName: 'web',
      containerPort: 80,
      healthCheckGracePeriodSeconds: 0,
      loadBalancer: {
        kind: 'new',
        name: 'front',
        subnetIds: ['subnet-1', 'subnet-2'],
        securityGroupIds: ['sg-1'],
      },
      listener: { kind: 'new', port: 80 },
      targetGroup: { kind: 'new', name: 'web', vpcId: VPC_ID, healthCheckPath: '/' },
    });
  });

  it('should have no errors and no input while load balancing is off', () => {
    const values = { ...DEFAULT_LOAD_BALANCING, listenerPort: 'x' };
    expect(definedErrors(values)).toEqual({});
    expect(toLoadBalancingInput(values, LOOKUPS)).toBeUndefined();
  });

  it('should ask for every missing value of a new load balancer', () => {
    // Act
    const errors = definedErrors(
      {
        ...NEW_VALUES,
        newLoadBalancerName: '',
        newTargetGroupName: '',
        listenerPort: '0',
        healthCheckPath: 'health',
        gracePeriod: '',
      },
      { containerPorts: [] },
    );

    // Assert
    expect(errors).toEqual({
      containerPort: 'Choose a container and port.',
      newLoadBalancerName: 'Enter a load balancer name.',
      newTargetGroupName: 'Enter a target group name.',
      listenerPort: 'Enter a number from 1 to 65535.',
      healthCheckPath: 'Enter a path that starts with /.',
      gracePeriod: 'Enter a whole number.',
    });
  });

  it('should refuse taken names and a single Availability Zone', () => {
    // Act
    const taken = definedErrors(NEW_VALUES, {
      loadBalancers: [createLoadBalancer({ name: 'front' })],
      targetGroups: [createTargetGroup({ name: 'web' })],
    });
    const oneZone = definedErrors(NEW_VALUES, { loadBalancerSubnetIds: ['subnet-1'] });
    const networkInOneZone = definedErrors(
      { ...NEW_VALUES, type: 'network' },
      { loadBalancerSubnetIds: ['subnet-1'] },
    );

    // Assert
    expect(taken).toEqual({
      newLoadBalancerName: 'A load balancer named front already exists.',
      newTargetGroupName: 'A target group named web already exists.',
    });
    expect(oneZone.newLoadBalancerName).toMatch(/needs at least two Availability Zones/);
    expect(networkInOneZone).toEqual({});
  });

  it('should need a free path rule for a new target group on an existing listener', () => {
    // Arrange
    const rules = [{ ruleId: '1', arn: '', priority: '1', isDefault: false }].map((item) => ({
      ...item,
      name: null,
      conditions: [],
      transforms: [],
      actions: [],
    }));

    // Act
    const errors = definedErrors(EXISTING_LISTENER, { rules });
    const valid = { ...EXISTING_LISTENER, pathPattern: '/api/*', priority: '2' };

    // Assert
    expect(errors).toEqual({
      pathPattern: 'Enter a path that starts with /.',
      priority: 'The listener already has a rule with the evaluation order 1.',
    });
    expect(definedErrors(valid, { rules })).toEqual({});
    expect(toLoadBalancingInput(valid, LOOKUPS)).toMatchObject({
      listener: { kind: 'existing', listenerId: '2222' },
      targetGroup: { kind: 'new', rule: { pathPattern: '/api/*', priority: 2 } },
    });
  });

  it('should refuse a new listener on a port the load balancer already uses', () => {
    // Act
    const errors = definedErrors(
      { ...EXISTING_LISTENER, listenerMode: 'new' },
      {
        listeners: [
          {
            listenerId: '2222',
            arn: '',
            protocol: 'HTTP',
            port: 80,
            defaultActions: [],
            sslPolicy: null,
            certificateArn: null,
            mutualAuthentication: null,
            alpnPolicy: null,
          },
        ],
      },
    );

    // Assert
    expect(errors).toEqual({
      listenerPort: 'The load balancer already has a listener on port 80.',
    });
  });

  it('should only offer target groups the listener can reach', () => {
    // Arrange
    const targetGroups = [
      createTargetGroup({ name: 'free', targetType: 'ip' }),
      createTargetGroup({ name: 'here', targetType: 'ip', loadBalancers: [usedBy('front')] }),
      createTargetGroup({ name: 'elsewhere', targetType: 'ip', loadBalancers: [usedBy('other')] }),
      createTargetGroup({ name: 'instances', targetType: 'instance' }),
      createTargetGroup({ name: 'tcp', targetType: 'ip', protocol: 'TCP' }),
      createTargetGroup({ name: 'other-vpc', targetType: 'ip', vpcId: 'vpc-2' }),
    ];
    const names = (values: LoadBalancingValues) =>
      matchingTargetGroups(values, { targetGroups, vpcId: VPC_ID }).map((group) => group.name);

    // Assert
    expect(names({ ...EXISTING_LISTENER, listenerMode: 'new' })).toEqual(['free', 'here']);
    expect(names(EXISTING_LISTENER)).toEqual(['here']);
    expect(names(NEW_VALUES)).toEqual(['free']);
  });

  it('should drop choices that a change makes impossible', () => {
    // Act
    const newLoadBalancer = changeLoadBalancing(EXISTING_LISTENER, { loadBalancerMode: 'new' });
    const otherLoadBalancer = changeLoadBalancing(EXISTING_LISTENER, { loadBalancerName: 'b' });
    const networkListener = changeLoadBalancing(EXISTING_LISTENER, { type: 'network' });

    // Assert
    expect(newLoadBalancer.listenerMode).toBe('new');
    expect(otherLoadBalancer.listenerId).toBeNull();
    expect(networkListener).toMatchObject({ loadBalancerName: null, targetGroupMode: 'existing' });
  });

  it.each([
    ['the port itself', rule({}), true],
    ['a range around the port', rule({ fromPort: 1, toPort: 1024 }), true],
    ['all traffic', rule({ ipProtocol: '-1', fromPort: null, toPort: null }), true],
    ['another port', rule({ fromPort: 443, toPort: 443 }), false],
    ['UDP on the port', rule({ ipProtocol: 'udp' }), false],
  ])('should tell whether a rule for %s admits TCP port 80', (_case, inboundRule, expected) => {
    expect(admitsPort([inboundRule], 80)).toBe(expected);
  });
});
