import {
  CreateTrafficMirrorFilterCommand,
  CreateTrafficMirrorFilterRuleCommand,
  CreateTrafficMirrorSessionCommand,
  CreateTrafficMirrorTargetCommand,
  DeleteTrafficMirrorFilterCommand,
  DescribeTrafficMirrorFilterRulesCommand,
  DescribeTrafficMirrorFiltersCommand,
  DescribeTrafficMirrorSessionsCommand,
  DescribeTrafficMirrorTargetsCommand,
  EC2Client,
  ModifyTrafficMirrorFilterNetworkServicesCommand,
  ModifyTrafficMirrorFilterRuleCommand,
  ModifyTrafficMirrorSessionCommand,
} from '@aws-sdk/client-ec2';
import {
  DescribeLoadBalancersCommand,
  ElasticLoadBalancingV2Client,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import {
  createTrafficMirrorFiltersRoutes,
  createTrafficMirrorSessionsRoutes,
  createTrafficMirrorTargetsRoutes,
} from './routes.js';

const ec2Mock = mockClient(EC2Client);
const elbMock = mockClient(ElasticLoadBalancingV2Client);
const TARGET_ID = 'tmt-0aaa';
const FILTER_ID = 'tmf-0aaa';
const RULE_ID = 'tmfr-0aaa';
const SESSION_ID = 'tms-0aaa';
const INTERFACE_ID = 'eni-0aaa';
const LOAD_BALANCER_ARN =
  'arn:aws:elasticloadbalancing:us-east-1:000000000000:loadbalancer/net/capture/0a1b';

beforeEach(() => {
  ec2Mock.reset();
  elbMock.reset();
});

describe('/api/vpc/traffic-mirror-targets', () => {
  const call = (path: string, method?: string, body?: unknown) =>
    callRoutes(createTrafficMirrorTargetsRoutes(createTestContext()), path, method, body);

  it('should list each kind of target with the resource it stands for', async () => {
    // Arrange
    ec2Mock.on(DescribeTrafficMirrorTargetsCommand).resolves({
      TrafficMirrorTargets: [
        {
          TrafficMirrorTargetId: TARGET_ID,
          Type: 'network-interface',
          NetworkInterfaceId: INTERFACE_ID,
          Description: 'capture',
          OwnerId: '000000000000',
          Tags: [{ Key: 'Name', Value: 'capture' }],
        },
        { Type: 'network-load-balancer', NetworkLoadBalancerArn: LOAD_BALANCER_ARN },
        { Type: 'gateway-load-balancer-endpoint', GatewayLoadBalancerEndpointId: 'vpce-0aaa' },
      ],
    });

    // Act
    const response = await call('/');

    // Assert
    expect(response).toEqual({
      status: 200,
      body: {
        trafficMirrorTargets: [
          {
            trafficMirrorTargetId: TARGET_ID,
            name: 'capture',
            description: 'capture',
            targetType: 'network-interface',
            resourceId: INTERFACE_ID,
            ownerId: '000000000000',
            tags: [{ key: 'Name', value: 'capture' }],
          },
          expect.objectContaining({ resourceId: LOAD_BALANCER_ARN }),
          expect.objectContaining({ resourceId: 'vpce-0aaa' }),
        ],
      },
    });
  });

  it('should refuse a Network Load Balancer that does not exist', async () => {
    // Arrange
    elbMock.on(DescribeLoadBalancersCommand).resolves({ LoadBalancers: [] });

    // Act
    const response = await call('/', 'POST', {
      targetType: 'network-load-balancer',
      resourceId: LOAD_BALANCER_ARN,
    });

    // Assert
    expect(response.status).toBe(404);
    expect(ec2Mock.commandCalls(CreateTrafficMirrorTargetCommand)).toHaveLength(0);
  });

  it('should create a target for an existing Network Load Balancer', async () => {
    // Arrange
    elbMock.on(DescribeLoadBalancersCommand).resolves({
      LoadBalancers: [{ LoadBalancerArn: LOAD_BALANCER_ARN, Type: 'network' }],
    });
    ec2Mock
      .on(CreateTrafficMirrorTargetCommand)
      .resolves({ TrafficMirrorTarget: { TrafficMirrorTargetId: TARGET_ID } });

    // Act
    const response = await call('/', 'POST', {
      name: 'capture',
      targetType: 'network-load-balancer',
      resourceId: LOAD_BALANCER_ARN,
    });

    // Assert
    expect(response.status).toBe(201);
    expect(ec2Mock.commandCalls(CreateTrafficMirrorTargetCommand)[0]?.args[0].input).toEqual({
      NetworkLoadBalancerArn: LOAD_BALANCER_ARN,
      TagSpecifications: [
        { ResourceType: 'traffic-mirror-target', Tags: [{ Key: 'Name', Value: 'capture' }] },
      ],
    });
  });

  it('should refuse a resource that does not fit the target type', async () => {
    const body = { targetType: 'network-interface', resourceId: 'vpce-0aaa' };

    expect((await call('/', 'POST', body)).status).toBe(400);
  });

  it('should answer 404 for a target that does not exist', async () => {
    ec2Mock.on(DescribeTrafficMirrorTargetsCommand).resolves({ TrafficMirrorTargets: [] });

    expect((await call(`/${TARGET_ID}`)).status).toBe(404);
  });
});

describe('/api/vpc/traffic-mirror-filters', () => {
  const call = (path: string, method?: string, body?: unknown) =>
    callRoutes(createTrafficMirrorFiltersRoutes(createTestContext()), path, method, body);
  const HTTPS_RULE = {
    ruleNumber: 100,
    ruleAction: 'accept',
    protocol: 6,
    destinationPortRange: { from: 443, to: 443 },
    sourceCidrBlock: '0.0.0.0/0',
    destinationCidrBlock: '10.0.0.0/16',
  };

  it('should create the filter with its network service and the rules of both directions', async () => {
    // Arrange
    ec2Mock
      .on(CreateTrafficMirrorFilterCommand)
      .resolves({ TrafficMirrorFilter: { TrafficMirrorFilterId: FILTER_ID } });
    ec2Mock.on(ModifyTrafficMirrorFilterNetworkServicesCommand).resolves({});
    ec2Mock.on(CreateTrafficMirrorFilterRuleCommand).resolves({});
    ec2Mock.on(DescribeTrafficMirrorFiltersCommand).resolves({
      TrafficMirrorFilters: [
        {
          TrafficMirrorFilterId: FILTER_ID,
          NetworkServices: ['amazon-dns'],
          IngressFilterRules: [
            { TrafficMirrorFilterRuleId: 'tmfr-0bbb', RuleNumber: 200 },
            {
              TrafficMirrorFilterRuleId: RULE_ID,
              RuleNumber: 100,
              DestinationPortRange: { FromPort: 443, ToPort: 443 },
            },
          ],
        },
      ],
    });

    // Act
    const response = await call('/', 'POST', {
      mirrorsAmazonDns: true,
      inboundRules: [HTTPS_RULE],
      outboundRules: [{ ...HTTPS_RULE, protocol: null, destinationPortRange: null }],
    });

    // Assert
    expect(response).toMatchObject({
      status: 201,
      body: {
        trafficMirrorFilter: {
          trafficMirrorFilterId: FILTER_ID,
          mirrorsAmazonDns: true,
          inboundRules: [
            { ruleId: RULE_ID, destinationPortRange: { from: 443, to: 443 } },
            { ruleId: 'tmfr-0bbb', destinationPortRange: null },
          ],
          outboundRules: [],
        },
      },
    });
    const rules = ec2Mock
      .commandCalls(CreateTrafficMirrorFilterRuleCommand)
      .map(({ args }) => args[0].input);
    expect(rules).toEqual([
      expect.objectContaining({
        TrafficDirection: 'ingress',
        Protocol: 6,
        DestinationPortRange: { FromPort: 443, ToPort: 443 },
      }),
      expect.objectContaining({ TrafficDirection: 'egress', Protocol: undefined }),
    ]);
  });

  it('should delete the filter again when a rule is refused', async () => {
    // Arrange
    ec2Mock
      .on(CreateTrafficMirrorFilterCommand)
      .resolves({ TrafficMirrorFilter: { TrafficMirrorFilterId: FILTER_ID } });
    ec2Mock.on(CreateTrafficMirrorFilterRuleCommand).rejects(
      Object.assign(new Error('Rule number 100 is already in use'), {
        name: 'TrafficMirrorFilterRuleAlreadyExists',
        $metadata: { httpStatusCode: 400 },
      }),
    );
    ec2Mock.on(DeleteTrafficMirrorFilterCommand).resolves({});

    // Act
    const response = await call('/', 'POST', { inboundRules: [HTTPS_RULE] });

    // Assert
    expect(response).toMatchObject({
      status: 400,
      body: { error: { code: 'TrafficMirrorFilterRuleAlreadyExists' } },
    });
    expect(ec2Mock.commandCalls(DeleteTrafficMirrorFilterCommand)[0]?.args[0].input).toEqual({
      TrafficMirrorFilterId: FILTER_ID,
    });
  });

  it('should refuse ports for a protocol without ports', async () => {
    const body = { inboundRules: [{ ...HTTPS_RULE, protocol: 1 }] };

    expect((await call('/', 'POST', body)).status).toBe(400);
    expect(ec2Mock.commandCalls(CreateTrafficMirrorFilterCommand)).toHaveLength(0);
  });

  it('should send only the settings of a rule that it gets', async () => {
    // Arrange
    ec2Mock.on(ModifyTrafficMirrorFilterRuleCommand).resolves({});

    // Act
    await call(`/${FILTER_ID}/rules/${RULE_ID}`, 'PATCH', { description: 'Web' });

    // Assert
    expect(ec2Mock.commandCalls(ModifyTrafficMirrorFilterRuleCommand)[0]?.args[0].input).toEqual({
      TrafficMirrorFilterRuleId: RULE_ID,
      Description: 'Web',
    });
  });

  it('should remove the ports with a protocol that has none', async () => {
    // Arrange
    ec2Mock.on(ModifyTrafficMirrorFilterRuleCommand).resolves({});

    // Act
    await call(`/${FILTER_ID}/rules/${RULE_ID}`, 'PATCH', { protocol: 1 });

    // Assert
    expect(ec2Mock.commandCalls(ModifyTrafficMirrorFilterRuleCommand)[0]?.args[0].input).toEqual({
      TrafficMirrorFilterRuleId: RULE_ID,
      Protocol: 1,
      RemoveFields: ['source-port-range', 'destination-port-range'],
    });
  });

  it.each([
    ['TCP', 6, 204, 1],
    ['ICMP', 1, 409, 0],
    ['all protocols', undefined, 409, 0],
  ])(
    'should change only the ports of a rule while it has them: %s',
    async (_name, protocol, status, changes) => {
      // Arrange
      ec2Mock
        .on(DescribeTrafficMirrorFilterRulesCommand, { TrafficMirrorFilterRuleIds: [RULE_ID] })
        .resolves({ TrafficMirrorFilterRules: [{ RuleNumber: 100, Protocol: protocol }] });
      ec2Mock.on(ModifyTrafficMirrorFilterRuleCommand).resolves({});

      // Act
      const response = await call(`/${FILTER_ID}/rules/${RULE_ID}`, 'PATCH', {
        destinationPortRange: { from: 8443, to: 8443 },
      });

      // Assert
      expect(response.status).toBe(status);
      expect(ec2Mock.commandCalls(ModifyTrafficMirrorFilterRuleCommand)).toHaveLength(changes);
    },
  );

  it('should remove the fields that a changed rule leaves empty', async () => {
    // Arrange
    ec2Mock.on(ModifyTrafficMirrorFilterRuleCommand).resolves({});

    // Act
    const response = await call(`/${FILTER_ID}/rules/${RULE_ID}`, 'PATCH', {
      ...HTTPS_RULE,
      sourcePortRange: null,
      description: '',
    });

    // Assert
    expect(response.status).toBe(204);
    expect(
      ec2Mock.commandCalls(ModifyTrafficMirrorFilterRuleCommand)[0]?.args[0].input,
    ).toMatchObject({
      TrafficMirrorFilterRuleId: RULE_ID,
      Protocol: 6,
      Description: undefined,
      RemoveFields: ['source-port-range', 'description'],
    });
  });

  it('should add and remove the network service', async () => {
    // Arrange
    ec2Mock.on(ModifyTrafficMirrorFilterNetworkServicesCommand).resolves({});

    // Act
    await call(`/${FILTER_ID}`, 'PATCH', { mirrorsAmazonDns: true });
    await call(`/${FILTER_ID}`, 'PATCH', { mirrorsAmazonDns: false });

    // Assert
    const inputs = ec2Mock
      .commandCalls(ModifyTrafficMirrorFilterNetworkServicesCommand)
      .map(({ args }) => args[0].input);
    expect(inputs).toEqual([
      { TrafficMirrorFilterId: FILTER_ID, AddNetworkServices: ['amazon-dns'] },
      { TrafficMirrorFilterId: FILTER_ID, RemoveNetworkServices: ['amazon-dns'] },
    ]);
  });
});

describe('/api/vpc/traffic-mirror-sessions', () => {
  const call = (path: string, method?: string, body?: unknown) =>
    callRoutes(createTrafficMirrorSessionsRoutes(createTestContext()), path, method, body);
  const SETTINGS = {
    trafficMirrorTargetId: TARGET_ID,
    trafficMirrorFilterId: FILTER_ID,
    sessionNumber: 1,
  };

  it('should create a session and leave out what is not set', async () => {
    // Arrange
    ec2Mock.on(DescribeTrafficMirrorTargetsCommand).resolves({ TrafficMirrorTargets: [] });
    ec2Mock.on(CreateTrafficMirrorSessionCommand).resolves({
      TrafficMirrorSession: {
        TrafficMirrorSessionId: SESSION_ID,
        NetworkInterfaceId: INTERFACE_ID,
        SessionNumber: 1,
        VirtualNetworkId: 7,
      },
    });

    // Act
    const response = await call('/', 'POST', { ...SETTINGS, networkInterfaceId: INTERFACE_ID });

    // Assert
    expect(response).toMatchObject({
      status: 201,
      body: {
        trafficMirrorSession: {
          trafficMirrorSessionId: SESSION_ID,
          virtualNetworkId: 7,
          packetLength: null,
        },
      },
    });
    expect(ec2Mock.commandCalls(CreateTrafficMirrorSessionCommand)[0]?.args[0].input).toEqual({
      NetworkInterfaceId: INTERFACE_ID,
      TrafficMirrorTargetId: TARGET_ID,
      TrafficMirrorFilterId: FILTER_ID,
      SessionNumber: 1,
    });
  });

  it('should refuse a source that is a mirror target', async () => {
    // Arrange
    ec2Mock.on(DescribeTrafficMirrorTargetsCommand).resolves({
      TrafficMirrorTargets: [{ TrafficMirrorTargetId: TARGET_ID }],
    });

    // Act
    const response = await call('/', 'POST', { ...SETTINGS, networkInterfaceId: INTERFACE_ID });

    // Assert
    expect(response).toMatchObject({
      status: 409,
      body: { error: { code: 'NetworkInterfaceIsMirrorTarget' } },
    });
    expect(ec2Mock.commandCalls(CreateTrafficMirrorSessionCommand)).toHaveLength(0);
  });

  it('should keep VNI 0 and remove an empty packet length', async () => {
    // Arrange
    ec2Mock.on(ModifyTrafficMirrorSessionCommand).resolves({});

    // Act
    const response = await call(`/${SESSION_ID}`, 'PATCH', {
      virtualNetworkId: 0,
      packetLength: null,
      description: 'web',
    });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(ModifyTrafficMirrorSessionCommand)[0]?.args[0].input).toEqual({
      TrafficMirrorSessionId: SESSION_ID,
      VirtualNetworkId: 0,
      Description: 'web',
      RemoveFields: ['packet-length'],
    });
  });

  it.each([{ sessionNumber: 0 }, { virtualNetworkId: 16_777_216 }, { packetLength: 8_501 }])(
    'should refuse %o',
    async (invalid) => {
      const body = { ...SETTINGS, ...invalid };

      expect((await call(`/${SESSION_ID}`, 'PATCH', body)).status).toBe(400);
    },
  );

  it('should answer 404 for a session that does not exist', async () => {
    ec2Mock.on(DescribeTrafficMirrorSessionsCommand).resolves({ TrafficMirrorSessions: [] });

    expect((await call(`/${SESSION_ID}`)).status).toBe(404);
  });
});
