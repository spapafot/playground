import { ACMClient, DeleteCertificateCommand, ImportCertificateCommand } from '@aws-sdk/client-acm';
import {
  AddListenerCertificatesCommand,
  AddTagsCommand,
  CreateListenerCommand,
  CreateLoadBalancerCommand,
  CreateRuleCommand,
  DeleteLoadBalancerCommand,
  DescribeListenerCertificatesCommand,
  DescribeListenersCommand,
  DescribeLoadBalancersCommand,
  DescribeRulesCommand,
  DescribeTagsCommand,
  DescribeTargetGroupsCommand,
  ElasticLoadBalancingV2Client,
  ElasticLoadBalancingV2ServiceException,
  ModifyListenerCommand,
  ModifyRuleCommand,
  RemoveTagsCommand,
  SetRulePrioritiesCommand,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import {
  CreateLoadBalancerListenersCommand,
  DescribeLoadBalancersCommand as DescribeClassicLoadBalancersCommand,
  ElasticLoadBalancingClient,
  ElasticLoadBalancingServiceException,
  SetLoadBalancerListenerSSLCertificateCommand,
} from '@aws-sdk/client-elastic-load-balancing';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDomainCertificate } from '../../apigateway/domain-names/test-domain-certificate.js';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createLoadBalancersRoutes } from './routes.js';

const ALB_ARN = 'arn:aws:elasticloadbalancing:us-east-1:000000000000:loadbalancer/app/web/91ed53c2';
const TG_ARN = 'arn:aws:elasticloadbalancing:us-east-1:000000000000:targetgroup/web-tg/c11b0633';
const OTHER_TG_ARN =
  'arn:aws:elasticloadbalancing:us-east-1:000000000000:targetgroup/new-tg/d22c1744';
const LISTENER_ARN = `${ALB_ARN.replace(':loadbalancer/', ':listener/')}/be79804c`;
const RULE_ARN = `${ALB_ARN.replace(':loadbalancer/', ':listener-rule/')}/be79804c/c4c03042`;
const OTHER_RULE_ARN = `${ALB_ARN.replace(':loadbalancer/', ':listener-rule/')}/be79804c/d5d14153`;
const CERTIFICATE_ARN = 'arn:aws:acm:us-east-1:000000000000:certificate/1111';
const TRUST_STORE_ARN =
  'arn:aws:elasticloadbalancing:us-east-1:000000000000:truststore/clients/abc123';
const LISTENERS = '/elbv2/web/listeners';
const LISTENER = `${LISTENERS}/be79804c`;
const FORWARD = { type: 'forward', targetGroups: [{ arn: TG_ARN }] };

const certificate = createTestDomainCertificate('web.example.com');
const importedCertificate = {
  privateKey: certificate.privateKey,
  certificateBody: certificate.certificate,
};

const elbv2Mock = mockClient(ElasticLoadBalancingV2Client);
const classicMock = mockClient(ElasticLoadBalancingClient);
const acmMock = mockClient(ACMClient);
const routes = createLoadBalancersRoutes(createTestContext());

function elbError(name: string) {
  return new ElasticLoadBalancingV2ServiceException({
    name,
    message: name,
    $fault: 'client',
    $metadata: { httpStatusCode: 400 },
  });
}

beforeEach(() => {
  elbv2Mock.reset();
  classicMock.reset();
  acmMock.reset();
  elbv2Mock.on(DescribeLoadBalancersCommand).resolves({
    LoadBalancers: [{ LoadBalancerArn: ALB_ARN, LoadBalancerName: 'web', Type: 'application' }],
  });
  elbv2Mock.on(DescribeListenersCommand).resolves({ Listeners: [{ ListenerArn: LISTENER_ARN }] });
  elbv2Mock.on(DescribeRulesCommand).resolves({
    Rules: [
      { RuleArn: RULE_ARN, Priority: '10' },
      { RuleArn: OTHER_RULE_ARN, Priority: '20' },
    ],
  });
  elbv2Mock.on(DescribeTagsCommand).resolves({ TagDescriptions: [] });
  elbv2Mock.on(CreateListenerCommand).resolves({ Listeners: [{ ListenerArn: LISTENER_ARN }] });
  elbv2Mock.on(ModifyListenerCommand).resolves({ Listeners: [{ ListenerArn: LISTENER_ARN }] });
  acmMock.on(ImportCertificateCommand).resolves({ CertificateArn: CERTIFICATE_ARN });
  acmMock.on(DeleteCertificateCommand).resolves({});
});

describe('listeners', () => {
  describe('routing actions', () => {
    it.each([
      [
        'a weighted forward with stickiness',
        {
          type: 'forward',
          targetGroups: [
            { arn: TG_ARN, weight: 80 },
            { arn: OTHER_TG_ARN, weight: 20 },
          ],
          stickinessSeconds: 3600,
        },
        {
          Type: 'forward',
          ForwardConfig: {
            TargetGroups: [
              { TargetGroupArn: TG_ARN, Weight: 80 },
              { TargetGroupArn: OTHER_TG_ARN, Weight: 20 },
            ],
            TargetGroupStickinessConfig: { Enabled: true, DurationSeconds: 3600 },
          },
        },
      ],
      [
        'a redirect',
        {
          type: 'redirect',
          protocol: 'HTTPS',
          host: '#{host}',
          port: '443',
          path: '/#{path}',
          query: '#{query}',
          statusCode: 'HTTP_301',
        },
        {
          Type: 'redirect',
          RedirectConfig: {
            Protocol: 'HTTPS',
            Host: '#{host}',
            Port: '443',
            Path: '/#{path}',
            Query: '#{query}',
            StatusCode: 'HTTP_301',
          },
        },
      ],
      [
        'a fixed response',
        {
          type: 'fixed-response',
          statusCode: '503',
          contentType: 'text/plain',
          messageBody: 'Back soon',
        },
        {
          Type: 'fixed-response',
          FixedResponseConfig: {
            StatusCode: '503',
            ContentType: 'text/plain',
            MessageBody: 'Back soon',
          },
        },
      ],
    ])('should create a listener with %s', async (_label, action, expected) => {
      // Act
      const response = await callRoutes(routes, LISTENERS, 'POST', {
        protocol: 'HTTP',
        port: 80,
        action,
      });

      // Assert
      expect(response.status).toBe(201);
      expect(elbv2Mock.commandCalls(CreateListenerCommand)[0]?.args[0].input).toMatchObject({
        DefaultActions: [expected],
      });
    });

    it.each([
      ['a 3XX fixed response', { type: 'fixed-response', statusCode: '302' }],
      [
        'the same target group twice',
        { type: 'forward', targetGroups: [{ arn: TG_ARN }, { arn: TG_ARN }] },
      ],
      [
        'a redirect port out of range',
        {
          type: 'redirect',
          protocol: 'HTTPS',
          host: '#{host}',
          port: '70000',
          path: '/',
          query: '',
          statusCode: 'HTTP_301',
        },
      ],
    ])('should refuse %s', async (_label, action) => {
      // Act
      const response = await callRoutes(routes, LISTENERS, 'POST', {
        protocol: 'HTTP',
        port: 80,
        action,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(elbv2Mock.commandCalls(CreateListenerCommand)).toHaveLength(0);
    });
  });

  describe('certificates', () => {
    it('should create an HTTPS listener with the default policy and mutual authentication', async () => {
      // Act
      const response = await callRoutes(routes, LISTENERS, 'POST', {
        protocol: 'HTTPS',
        port: 443,
        action: FORWARD,
        certificateArn: CERTIFICATE_ARN,
        mutualAuthentication: { mode: 'verify', trustStoreArn: TRUST_STORE_ARN },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(elbv2Mock.commandCalls(CreateListenerCommand)[0]?.args[0].input).toMatchObject({
        Protocol: 'HTTPS',
        SslPolicy: 'ELBSecurityPolicy-TLS13-1-2-2021-06',
        Certificates: [{ CertificateArn: CERTIFICATE_ARN }],
        MutualAuthentication: {
          Mode: 'verify',
          TrustStoreArn: TRUST_STORE_ARN,
          IgnoreClientCertificateExpiry: false,
          AdvertiseTrustStoreCaNames: 'off',
        },
      });
    });

    it.each([
      ['an HTTPS listener without a certificate', { protocol: 'HTTPS', port: 443 }],
      [
        'an HTTP listener with one',
        { protocol: 'HTTP', port: 80, certificateArn: CERTIFICATE_ARN },
      ],
      [
        'two certificate sources',
        { protocol: 'HTTPS', port: 443, certificateArn: CERTIFICATE_ARN, importedCertificate },
      ],
    ])('should refuse %s', async (_label, listener) => {
      // Act
      const response = await callRoutes(routes, LISTENERS, 'POST', {
        ...listener,
        action: FORWARD,
      });

      // Assert
      expect(response.status).toBe(400);
    });

    it('should name the target group that belongs to another load balancer', async () => {
      // Arrange
      elbv2Mock.on(CreateListenerCommand).rejects(
        new ElasticLoadBalancingV2ServiceException({
          name: 'TargetGroupAssociationLimitException',
          message: `The following target groups cannot be associated with more than one load balancer: ${TG_ARN}`,
          $fault: 'client',
          $metadata: { httpStatusCode: 400 },
        }),
      );

      // Act
      const response = await callRoutes(routes, LISTENERS, 'POST', {
        protocol: 'HTTP',
        port: 80,
        action: FORWARD,
      });

      // Assert
      expect(response.body).toEqual({
        error: {
          code: 'TargetGroupAssociationLimitException',
          message:
            'Another load balancer uses web-tg, and a target group can have only one. Choose another target group.',
        },
      });
    });

    it('should import a typed certificate and use it', async () => {
      // Act
      const response = await callRoutes(routes, LISTENERS, 'POST', {
        protocol: 'HTTPS',
        port: 443,
        action: FORWARD,
        importedCertificate,
      });

      // Assert
      expect(response.status).toBe(201);
      expect(JSON.stringify(response.body)).not.toContain('PRIVATE KEY');
      expect(elbv2Mock.commandCalls(CreateListenerCommand)[0]?.args[0].input.Certificates).toEqual([
        { CertificateArn: CERTIFICATE_ARN },
      ]);
      expect(acmMock.commandCalls(DeleteCertificateCommand)).toHaveLength(0);
    });

    it('should add a certificate', async () => {
      // Arrange
      elbv2Mock.on(DescribeListenerCertificatesCommand).resolves({ Certificates: [] });
      elbv2Mock.on(AddListenerCertificatesCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `${LISTENER}/certificates`, 'POST', {
        certificateArn: CERTIFICATE_ARN,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(elbv2Mock.commandCalls(AddListenerCertificatesCommand)[0]?.args[0].input).toEqual({
        ListenerArn: LISTENER_ARN,
        Certificates: [{ CertificateArn: CERTIFICATE_ARN }],
      });
    });

    it('should answer 409 for a certificate that the listener has', async () => {
      // Arrange: the emulator would answer a success and add nothing
      elbv2Mock.on(DescribeListenerCertificatesCommand).resolves({
        Certificates: [{ CertificateArn: CERTIFICATE_ARN, IsDefault: true }],
      });
      elbv2Mock.on(AddListenerCertificatesCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `${LISTENER}/certificates`, 'POST', {
        certificateArn: CERTIFICATE_ARN,
      });

      // Assert
      expect(response).toEqual({
        status: 409,
        body: {
          error: {
            code: 'DuplicateListenerCertificate',
            message: 'The listener already has this certificate.',
          },
        },
      });
      expect(elbv2Mock.commandCalls(AddListenerCertificatesCommand)).toHaveLength(0);
    });

    it('should delete the imported certificate again when the listener is refused', async () => {
      // Arrange
      elbv2Mock.on(CreateListenerCommand).rejects(elbError('DuplicateListener'));

      // Act
      const response = await callRoutes(routes, LISTENERS, 'POST', {
        protocol: 'HTTPS',
        port: 443,
        action: FORWARD,
        importedCertificate,
      });

      // Assert
      expect(response.status).toBe(409);
      expect(acmMock.commandCalls(DeleteCertificateCommand)[0]?.args[0].input).toEqual({
        CertificateArn: CERTIFICATE_ARN,
      });
    });

    it.each([
      [
        'a truncated certificate',
        'importedCertificate.certificateBody: Enter one PEM-encoded X.509 certificate',
        { ...importedCertificate, certificateBody: certificate.certificate.slice(0, 300) },
      ],
      [
        'a truncated certificate in the chain',
        'importedCertificate.certificateChain: Enter only PEM-encoded X.509 certificates',
        {
          ...importedCertificate,
          certificateChain: `${certificate.certificate}${certificate.certificate.slice(0, 300)}`,
        },
      ],
      [
        'a truncated private key',
        'importedCertificate.privateKey: Enter one unencrypted PEM private key',
        { ...importedCertificate, privateKey: certificate.privateKey.slice(0, 300) },
      ],
      [
        'the key of another certificate',
        'importedCertificate.privateKey: The private key does not belong to the certificate.',
        {
          ...importedCertificate,
          privateKey: createTestDomainCertificate('other.example.com').privateKey,
        },
      ],
    ])('should never send %s to the emulator', async (_label, message, broken) => {
      // Act
      const response = await callRoutes(routes, LISTENERS, 'POST', {
        protocol: 'HTTPS',
        port: 443,
        action: FORWARD,
        importedCertificate: broken,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({
        error: { message: expect.stringContaining(message) },
      });
      expect(acmMock.calls()).toHaveLength(0);
    });
  });

  it('should delete a new load balancer when one of its listeners is refused', async () => {
    // Arrange
    elbv2Mock.on(DescribeLoadBalancersCommand).rejects(elbError('LoadBalancerNotFoundException'));
    elbv2Mock
      .on(CreateLoadBalancerCommand)
      .resolves({ LoadBalancers: [{ LoadBalancerArn: ALB_ARN, LoadBalancerName: 'web' }] });
    elbv2Mock.on(CreateListenerCommand).rejects(elbError('UnsupportedCertificate'));
    elbv2Mock.on(DeleteLoadBalancerCommand).resolves({});

    // Act
    const response = await callRoutes(routes, '/', 'POST', {
      name: 'web',
      type: 'application',
      scheme: 'internal',
      subnetIds: ['subnet-00000000000000007'],
      listeners: [{ protocol: 'HTTP', port: 80, action: FORWARD }],
    });

    // Assert
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ error: { code: 'UnsupportedCertificate' } });
    expect(elbv2Mock.commandCalls(DeleteLoadBalancerCommand)[0]?.args[0].input).toEqual({
      LoadBalancerArn: ALB_ARN,
    });
  });

  it('should change only the sent setting of a listener', async () => {
    // Act
    const response = await callRoutes(routes, LISTENER, 'PATCH', { port: 8080 });

    // Assert
    expect(response.status).toBe(200);
    const input = elbv2Mock.commandCalls(ModifyListenerCommand)[0]?.args[0].input;
    expect(JSON.parse(JSON.stringify(input))).toEqual({ ListenerArn: LISTENER_ARN, Port: 8080 });
  });

  it('should refuse a change to HTTPS without a certificate', async () => {
    // Act
    const response = await callRoutes(routes, LISTENER, 'PATCH', { protocol: 'HTTPS' });

    // Assert
    expect(response.status).toBe(400);
    expect(elbv2Mock.commandCalls(ModifyListenerCommand)).toHaveLength(0);
  });

  describe('with a sign-in action made outside Playground', () => {
    const signIn = { Type: 'authenticate-oidc', Order: 1 } as const;
    const forward = { Type: 'forward', Order: 2, TargetGroupArn: TG_ARN } as const;

    beforeEach(() => {
      elbv2Mock.on(DescribeListenersCommand).resolves({
        Listeners: [{ ListenerArn: LISTENER_ARN, DefaultActions: [forward, signIn] }],
      });
      elbv2Mock.on(DescribeRulesCommand).resolves({
        Rules: [{ RuleArn: RULE_ARN, Priority: '10', Actions: [forward, signIn] }],
      });
    });

    it('should list the actions of listeners and rules in the order they run', async () => {
      // Act
      const listeners = await callRoutes(routes, LISTENERS);
      const rules = await callRoutes(routes, `${LISTENER}/rules`);

      // Assert
      const actions = [{ type: 'authenticate-oidc' }, { type: 'forward' }];
      expect(listeners.body).toMatchObject({ listeners: [{ defaultActions: actions }] });
      expect(rules.body).toMatchObject({ rules: [{ actions }] });
    });

    it('should keep the client secret of the sign-in to itself', async () => {
      // Arrange
      const clientSecret = 'not-for-the-browser';
      const secretSignIn = {
        ...signIn,
        AuthenticateOidcConfig: {
          Issuer: 'https://idp.example.com',
          AuthorizationEndpoint: 'https://idp.example.com/authorize',
          TokenEndpoint: 'https://idp.example.com/token',
          UserInfoEndpoint: 'https://idp.example.com/userinfo',
          ClientId: 'web',
          ClientSecret: clientSecret,
        },
      };
      elbv2Mock.on(DescribeListenersCommand).resolves({
        Listeners: [{ ListenerArn: LISTENER_ARN, DefaultActions: [secretSignIn, forward] }],
      });
      elbv2Mock.on(DescribeRulesCommand).resolves({
        Rules: [{ RuleArn: RULE_ARN, Priority: '10', Actions: [secretSignIn, forward] }],
      });
      elbv2Mock.on(DescribeTargetGroupsCommand).resolves({ TargetGroups: [] });
      elbv2Mock.on(ModifyListenerCommand).resolves({
        Listeners: [{ ListenerArn: LISTENER_ARN, DefaultActions: [secretSignIn, forward] }],
      });

      // Act
      const responses = [
        await callRoutes(routes, LISTENERS),
        await callRoutes(routes, `${LISTENER}/rules`),
        await callRoutes(routes, '/elbv2/web/resource-map'),
        await callRoutes(routes, LISTENER, 'PATCH', { port: 8080 }),
      ];

      // Assert
      expect(responses.map((response) => response.status)).toEqual([200, 200, 200, 200]);
      for (const { body } of responses) {
        expect(JSON.stringify(body)).toContain('authenticate-oidc');
        expect(JSON.stringify(body)).not.toContain(clientSecret);
      }
    });

    it.each([
      ['listener', LISTENER, { protocol: 'HTTP', port: 8080, action: FORWARD }],
      [
        'rule',
        `${LISTENER}/rules/c4c03042`,
        {
          priority: 15,
          conditions: [{ field: 'host-header', values: ['api.example.com'] }],
          action: FORWARD,
        },
      ],
    ])('should refuse a change of the %s, which would drop it', async (_label, path, body) => {
      // Act
      const response = await callRoutes(routes, path, 'PATCH', body);

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { code: 'UnsupportedAction' } });
      expect(elbv2Mock.commandCalls(ModifyListenerCommand)).toHaveLength(0);
      expect(elbv2Mock.commandCalls(ModifyRuleCommand)).toHaveLength(0);
      expect(elbv2Mock.commandCalls(SetRulePrioritiesCommand)).toHaveLength(0);
    });
  });

  it('should answer no URL for a load balancer that has no address on this machine', async () => {
    // Act
    const response = await callRoutes(routes, '/elbv2/web/url');

    // Assert
    expect(response).toEqual({ status: 200, body: { url: null } });
  });

  describe('on a port that is taken', () => {
    const PORT_TAKEN = {
      status: 409,
      body: {
        error: {
          code: 'DuplicateListenerException',
          message: 'The load balancer already has a listener on port 443. Enter another port.',
        },
      },
    };
    const other = { ListenerArn: LISTENER_ARN.replace('be79804c', '0f1e2d3c'), Port: 443 };

    // The emulator answers a create with the same settings with the listener that exists
    it('should create no listener and import no certificate', async () => {
      // Arrange
      elbv2Mock.on(DescribeListenersCommand).resolves({ Listeners: [other] });

      // Act
      const response = await callRoutes(routes, LISTENERS, 'POST', {
        protocol: 'HTTPS',
        port: 443,
        action: FORWARD,
        importedCertificate,
      });

      // Assert
      expect(response).toEqual(PORT_TAKEN);
      expect(elbv2Mock.commandCalls(CreateListenerCommand)).toHaveLength(0);
      expect(acmMock.calls()).toHaveLength(0);
    });

    it('should not move another listener there', async () => {
      // Arrange
      elbv2Mock
        .on(DescribeListenersCommand)
        .resolves({ Listeners: [{ ListenerArn: LISTENER_ARN, Port: 80 }, other] });

      // Act
      const taken = await callRoutes(routes, LISTENER, 'PATCH', { port: 443 });
      const own = await callRoutes(routes, LISTENER, 'PATCH', { port: 80 });

      // Assert
      expect(taken).toEqual(PORT_TAKEN);
      expect(own.status).toBe(200);
      expect(elbv2Mock.commandCalls(ModifyListenerCommand)).toHaveLength(1);
    });

    it('should add no second listener to a Gateway Load Balancer', async () => {
      // Arrange
      elbv2Mock.on(DescribeLoadBalancersCommand).resolves({
        LoadBalancers: [{ LoadBalancerArn: ALB_ARN, LoadBalancerName: 'web', Type: 'gateway' }],
      });

      // Act
      const response = await callRoutes(routes, LISTENERS, 'POST', { action: FORWARD });

      // Assert
      expect(response).toMatchObject({
        status: 409,
        body: { error: { code: 'DuplicateGatewayListener' } },
      });
      expect(elbv2Mock.commandCalls(CreateListenerCommand)).toHaveLength(0);
    });

    it('should add no listener to a Classic Load Balancer', async () => {
      // Arrange
      classicMock.on(DescribeClassicLoadBalancersCommand).resolves({
        LoadBalancerDescriptions: [
          {
            ListenerDescriptions: [
              { Listener: { Protocol: 'TCP', LoadBalancerPort: 443, InstancePort: 80 } },
            ],
          },
        ],
      });
      classicMock.on(CreateLoadBalancerListenersCommand).resolves({});

      // Act
      const response = await callRoutes(routes, '/classic/old/listeners', 'POST', {
        protocol: 'TCP',
        port: 443,
        instanceProtocol: 'TCP',
        instancePort: 80,
      });

      // Assert
      expect(response).toEqual(PORT_TAKEN);
      expect(classicMock.commandCalls(CreateLoadBalancerListenersCommand)).toHaveLength(0);
    });
  });

  it('should add an HTTPS listener to a Classic Load Balancer', async () => {
    // Arrange
    classicMock.on(DescribeClassicLoadBalancersCommand).resolves({
      LoadBalancerDescriptions: [{ LoadBalancerName: 'old' }],
    });
    classicMock.on(CreateLoadBalancerListenersCommand).resolves({});

    // Act
    const response = await callRoutes(routes, '/classic/old/listeners', 'POST', {
      protocol: 'HTTPS',
      port: 443,
      instanceProtocol: 'HTTP',
      instancePort: 80,
      certificateArn: CERTIFICATE_ARN,
    });

    // Assert
    expect(response.status).toBe(204);
    expect(
      classicMock.commandCalls(CreateLoadBalancerListenersCommand)[0]?.args[0].input.Listeners,
    ).toEqual([
      {
        Protocol: 'HTTPS',
        LoadBalancerPort: 443,
        InstanceProtocol: 'HTTP',
        InstancePort: 80,
        SSLCertificateId: CERTIFICATE_ARN,
      },
    ]);
  });

  describe('PUT /classic/:name/listeners/:port/certificate', () => {
    const path = '/classic/old/listeners/443/certificate';

    it('should give the listener another certificate', async () => {
      // Arrange
      classicMock.on(SetLoadBalancerListenerSSLCertificateCommand).resolves({});

      // Act
      const response = await callRoutes(routes, path, 'PUT', { certificateArn: CERTIFICATE_ARN });

      // Assert
      expect(response.status).toBe(204);
      expect(
        classicMock.commandCalls(SetLoadBalancerListenerSSLCertificateCommand)[0]?.args[0].input,
      ).toEqual({
        LoadBalancerName: 'old',
        LoadBalancerPort: 443,
        SSLCertificateId: CERTIFICATE_ARN,
      });
    });

    it('should delete an imported certificate again when the listener refuses it', async () => {
      // Arrange
      acmMock.on(ImportCertificateCommand).resolves({ CertificateArn: CERTIFICATE_ARN });
      acmMock.on(DeleteCertificateCommand).resolves({});
      classicMock.on(SetLoadBalancerListenerSSLCertificateCommand).rejects(
        new ElasticLoadBalancingServiceException({
          name: 'ListenerNotFound',
          message: 'The specified listener does not exist.',
          $fault: 'client',
          $metadata: { httpStatusCode: 400 },
        }),
      );

      // Act
      const response = await callRoutes(routes, path, 'PUT', {
        importedCertificate,
      });

      // Assert
      expect(response).toMatchObject({
        status: 404,
        body: { error: { code: 'ListenerNotFound' } },
      });
      expect(acmMock.commandCalls(DeleteCertificateCommand)[0]?.args[0].input).toEqual({
        CertificateArn: CERTIFICATE_ARN,
      });
    });

    it('should refuse a change without a certificate', async () => {
      // Act
      const response = await callRoutes(routes, path, 'PUT', {});

      // Assert
      expect(response.status).toBe(400);
      expect(classicMock.calls()).toHaveLength(0);
    });
  });
});

describe('listener rules', () => {
  const rule = {
    name: 'api',
    priority: 10,
    conditions: [{ field: 'host-header', values: ['api.example.com'] }],
    action: FORWARD,
  };

  it('should create a rule with every kind of condition and a name', async () => {
    // Arrange
    elbv2Mock.on(CreateRuleCommand).resolves({ Rules: [{ RuleArn: RULE_ARN, Priority: '5' }] });

    // Act
    const response = await callRoutes(routes, `${LISTENER}/rules`, 'POST', {
      name: 'api',
      priority: 5,
      conditions: [
        { field: 'http-request-method', values: ['GET'] },
        { field: 'source-ip', values: ['192.0.2.0/24'] },
        { field: 'http-header', headerName: 'X-Env', values: ['test*'] },
        { field: 'query-string', queryStrings: [{ key: 'v', value: '2' }, { value: 'beta' }] },
      ],
      action: FORWARD,
    });

    // Assert
    expect(response.status).toBe(201);
    expect(elbv2Mock.commandCalls(CreateRuleCommand)[0]?.args[0].input).toMatchObject({
      Tags: [{ Key: 'Name', Value: 'api' }],
      Conditions: [
        { Field: 'http-request-method', HttpRequestMethodConfig: { Values: ['GET'] } },
        { Field: 'source-ip', SourceIpConfig: { Values: ['192.0.2.0/24'] } },
        { Field: 'http-header', HttpHeaderConfig: { HttpHeaderName: 'X-Env', Values: ['test*'] } },
        {
          Field: 'query-string',
          QueryStringConfig: { Values: [{ Key: 'v', Value: '2' }, { Value: 'beta' }] },
        },
      ],
    });
  });

  it('should list what a rule rewrites in the request', async () => {
    // Arrange
    elbv2Mock.on(DescribeRulesCommand).resolves({
      Rules: [
        {
          RuleArn: RULE_ARN,
          Priority: '10',
          Transforms: [
            {
              Type: 'host-header-rewrite',
              HostHeaderRewriteConfig: {
                Rewrites: [{ Regex: '^.*$', Replace: 'api.example.com' }],
              },
            },
            {
              Type: 'url-rewrite',
              UrlRewriteConfig: { Rewrites: [{ Regex: '^/old', Replace: '/new' }] },
            },
          ],
        },
      ],
    });

    // Act
    const response = await callRoutes(routes, `${LISTENER}/rules`);

    // Assert
    expect(response.body).toMatchObject({
      rules: [
        {
          transforms: [
            { type: 'host-header-rewrite', regex: '^.*$', replace: 'api.example.com' },
            { type: 'url-rewrite', regex: '^/old', replace: '/new' },
          ],
        },
      ],
    });
  });

  it('should read and write the regular expressions of a condition', async () => {
    // Arrange
    const path = { Field: 'path-pattern', PathPatternConfig: { RegexValues: ['^/v[0-9]+$'] } };
    const host = { Field: 'host-header', HostHeaderConfig: { RegexValues: ['^api[.]'] } };
    const header = {
      Field: 'http-header',
      HttpHeaderConfig: { HttpHeaderName: 'X-Env', RegexValues: ['^t.st$'] },
    };
    elbv2Mock.on(DescribeRulesCommand).resolves({
      Rules: [{ RuleArn: RULE_ARN, Priority: '10', Conditions: [path, host, header] }],
    });
    const conditions = [
      { field: 'path-pattern', values: ['^/v[0-9]+$'], isRegex: true },
      { field: 'host-header', values: ['^api[.]'], isRegex: true },
      { field: 'http-header', headerName: 'X-Env', values: ['^t.st$'], isRegex: true },
    ];

    // Act
    const read = await callRoutes(routes, `${LISTENER}/rules`);
    const written = await callRoutes(routes, `${LISTENER}/rules/c4c03042`, 'PATCH', { conditions });

    // Assert
    expect(read.body).toMatchObject({ rules: [{ conditions }] });
    expect(written.status).toBe(204);
    expect(elbv2Mock.commandCalls(ModifyRuleCommand)[0]?.args[0].input.Conditions).toEqual([
      path,
      host,
      header,
    ]);
  });

  it.each([
    ['more than five values', [{ field: 'path-pattern', values: ['1', '2', '3', '4', '5', '6'] }]],
    ['a source IP that is no CIDR block', [{ field: 'source-ip', values: ['192.0.2.1'] }]],
    [
      'a second path condition',
      [
        { field: 'path-pattern', values: ['/a'] },
        { field: 'path-pattern', values: ['/b'] },
      ],
    ],
  ])('should refuse %s', async (_label, conditions) => {
    // Act
    const response = await callRoutes(routes, `${LISTENER}/rules`, 'POST', { ...rule, conditions });

    // Assert
    expect(response.status).toBe(400);
  });

  it('should modify a rule and move it to a free priority', async () => {
    // Act
    const response = await callRoutes(routes, `${LISTENER}/rules/c4c03042`, 'PATCH', {
      ...rule,
      priority: 15,
    });

    // Assert
    expect(response.status).toBe(204);
    expect(elbv2Mock.commandCalls(ModifyRuleCommand)[0]?.args[0].input.RuleArn).toBe(RULE_ARN);
    expect(elbv2Mock.commandCalls(SetRulePrioritiesCommand)[0]?.args[0].input).toEqual({
      RulePriorities: [{ RuleArn: RULE_ARN, Priority: 15 }],
    });
  });

  it('should leave the parts of a rule alone that an edit does not name', async () => {
    // Act
    const renamed = await callRoutes(routes, `${LISTENER}/rules/c4c03042`, 'PATCH', {
      name: 'api',
    });
    const unnamed = await callRoutes(routes, `${LISTENER}/rules/c4c03042`, 'PATCH', { name: '' });
    const redirected = await callRoutes(routes, `${LISTENER}/rules/c4c03042`, 'PATCH', {
      action: FORWARD,
    });

    // Assert
    expect([renamed.status, unnamed.status, redirected.status]).toEqual([204, 204, 204]);
    expect(elbv2Mock.commandCalls(AddTagsCommand)[0]?.args[0].input).toEqual({
      ResourceArns: [RULE_ARN],
      Tags: [{ Key: 'Name', Value: 'api' }],
    });
    expect(elbv2Mock.commandCalls(RemoveTagsCommand)[0]?.args[0].input).toEqual({
      ResourceArns: [RULE_ARN],
      TagKeys: ['Name'],
    });
    const changes = elbv2Mock.commandCalls(ModifyRuleCommand).map((call) => call.args[0].input);
    expect(JSON.parse(JSON.stringify(changes))).toEqual([
      { RuleArn: RULE_ARN, Actions: [{ Type: 'forward', TargetGroupArn: TG_ARN }] },
    ]);
    expect(elbv2Mock.commandCalls(SetRulePrioritiesCommand)).toHaveLength(0);
  });

  it('should leave the rule unchanged when the priority belongs to another rule', async () => {
    // Act
    const response = await callRoutes(routes, `${LISTENER}/rules/c4c03042`, 'PATCH', {
      ...rule,
      priority: 20,
    });

    // Assert
    expect(response.body).toMatchObject({ error: { code: 'PriorityInUseException' } });
    expect(elbv2Mock.commandCalls(ModifyRuleCommand)).toHaveLength(0);
  });

  it('should refuse to move a rule to the priority of one that stays', async () => {
    // Act
    const response = await callRoutes(routes, `${LISTENER}/rule-priorities`, 'PUT', {
      priorities: [{ ruleId: 'c4c03042', priority: 20 }],
    });

    // Assert
    expect(response.body).toEqual({
      error: { code: 'PriorityInUseException', message: 'Another rule has the priority 20.' },
    });
    expect(elbv2Mock.commandCalls(SetRulePrioritiesCommand)).toHaveLength(0);
  });

  it('should refuse a rule name with characters that a tag cannot have', async () => {
    // Act
    const response = await callRoutes(routes, `${LISTENER}/rules/c4c03042`, 'PATCH', {
      name: '<api>',
    });

    // Assert
    expect(response.body).toMatchObject({
      error: { message: 'name: Use only letters, numbers, spaces and + - = . _ : / @.' },
    });
    expect(elbv2Mock.commandCalls(AddTagsCommand)).toHaveLength(0);
  });

  it('should swap the priorities of two rules in one call', async () => {
    // Act
    const response = await callRoutes(routes, `${LISTENER}/rule-priorities`, 'PUT', {
      priorities: [
        { ruleId: 'c4c03042', priority: 20 },
        { ruleId: 'd5d14153', priority: 10 },
      ],
    });

    // Assert
    expect(response.status).toBe(204);
    expect(elbv2Mock.commandCalls(SetRulePrioritiesCommand)[0]?.args[0].input).toEqual({
      RulePriorities: [
        { RuleArn: RULE_ARN, Priority: 20 },
        { RuleArn: OTHER_RULE_ARN, Priority: 10 },
      ],
    });
  });
});
