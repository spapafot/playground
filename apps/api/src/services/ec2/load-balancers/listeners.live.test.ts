import http from 'node:http';
import https from 'node:https';
import { ACMClient, DeleteCertificateCommand, ListCertificatesCommand } from '@aws-sdk/client-acm';
import { DescribeSubnetsCommand, EC2Client } from '@aws-sdk/client-ec2';
import {
  type Action,
  CreateRuleCommand,
  DescribeRulesCommand,
  ElasticLoadBalancingV2Client,
  ModifyListenerCommand,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { createTestDomainCertificate } from '../../apigateway/domain-names/test-domain-certificate.js';
import type { ClassicLoadBalancerDetail } from './classic-load-balancers-service.js';
import type { RuleSummary } from './listener-actions.js';
import type {
  ListenerCertificate,
  ListenerSummary,
  SslPolicySummary,
} from './listeners-service.js';

const REQUEST_TIMEOUT_MS = 10_000;
const CERTIFICATE_WAIT = { timeout: 10_000, interval: 250 };
const app = liveApp();
const config = loadConfig();
const clients = new ClientFactory(config, new EmulatorConnection(config));
const getEc2 = clients.provider('live-listeners-ec2', (base) => new EC2Client(base));
const getAcm = clients.provider('live-listeners-acm', (base) => new ACMClient(base));
const getElbv2 = clients.provider(
  'live-listeners-elbv2',
  (base) => new ElasticLoadBalancingV2Client(base),
);

const suffix = uniqueName('l').slice(-10);
const albName = `lc-ec2s-${suffix}-alb`;
const groupNames = [`lc-ec2s-${suffix}-a`, `lc-ec2s-${suffix}-b`];
const classicName = `lc-ec2s-${suffix}-clb`;
const domainName = `${suffix}.lc-ec2s.example.com`;
const LISTENERS = `/load-balancers/elbv2/${albName}/listeners`;
const OK_RESPONSE = {
  type: 'fixed-response',
  statusCode: '200',
  contentType: 'text/plain',
  messageBody: 'default action',
};

let subnetIds: string[] = [];
const groupArns: string[] = [];

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`/api/ec2${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function readJson<Body>(response: Response, status = 200): Promise<Body> {
  const text = await response.text();
  expect(response.status, text).toBe(status);
  return JSON.parse(text) as Body;
}

async function listListeners(): Promise<ListenerSummary[]> {
  const body = await readJson<{ listeners: ListenerSummary[] }>(await send(LISTENERS));
  return body.listeners;
}

interface Answer {
  status: number;
  location: string | undefined;
  body: string;
}

/** A request with its own Host header, which fetch does not allow. */
function requestUrl(url: string, options: https.RequestOptions = {}): Promise<Answer> {
  const client = url.startsWith('https:') ? https : http;
  return new Promise((resolve, reject) => {
    const request = client.get(url, { timeout: REQUEST_TIMEOUT_MS, ...options }, (response) => {
      let body = '';
      response.on('data', (chunk: Buffer) => (body += chunk.toString()));
      response.on('end', () =>
        resolve({
          status: response.statusCode ?? 0,
          location: response.headers.location,
          body,
        }),
      );
    });
    request.on('timeout', () => request.destroy(new Error('The load balancer did not answer')));
    request.on('error', reject);
  });
}

async function findCertificates(): Promise<string[]> {
  const response = await getAcm().send(new ListCertificatesCommand({}));
  return (response.CertificateSummaryList ?? [])
    .filter((certificate) => certificate.DomainName?.endsWith(domainName))
    .map((certificate) => certificate.CertificateArn ?? '');
}

describeLive('EC2 listeners against the emulator', () => {
  beforeAll(async () => {
    const subnets = await getEc2().send(
      new DescribeSubnetsCommand({ Filters: [{ Name: 'default-for-az', Values: ['true'] }] }),
    );
    subnetIds = (subnets.Subnets ?? []).slice(0, 2).map((subnet) => subnet.SubnetId ?? '');
    for (const name of groupNames) {
      const { targetGroup } = await readJson<{ targetGroup: { arn: string } }>(
        await send('/target-groups', 'POST', {
          name,
          targetType: 'instance',
          protocol: 'HTTP',
          port: 80,
          vpcId: subnets.Subnets?.[0]?.VpcId,
          targets: [],
        }),
        201,
      );
      groupArns.push(targetGroup.arn);
    }
    await readJson(
      await send('/load-balancers', 'POST', {
        name: albName,
        type: 'application',
        scheme: 'internet-facing',
        subnetIds,
        listeners: [{ protocol: 'HTTP', port: 80, action: OK_RESPONSE }],
      }),
      201,
    );
    // It answers 503 while it is provisioning
    await vi.waitFor(
      async () => {
        const { loadBalancer } = await readJson<{ loadBalancer: { state: string } }>(
          await send(`/load-balancers/elbv2/${albName}`),
        );
        expect(loadBalancer.state).toBe('active');
      },
      { timeout: REQUEST_TIMEOUT_MS },
    );
  });

  afterAll(async () => {
    await send(`/load-balancers/elbv2/${albName}`, 'DELETE');
    await send(`/load-balancers/classic/${classicName}`, 'DELETE');
    for (const name of groupNames) await send(`/target-groups/${name}`, 'DELETE');
    for (const CertificateArn of await findCertificates()) {
      // A certificate stays in use for a moment after its listener is gone
      await vi.waitFor(
        () => getAcm().send(new DeleteCertificateCommand({ CertificateArn })),
        CERTIFICATE_WAIT,
      );
    }
  });

  it('should answer the address of the load balancer and serve its default action', async () => {
    const { url } = await readJson<{ url: string }>(
      await send(`/load-balancers/elbv2/${albName}/url`),
    );
    const answer = await requestUrl(url);

    expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(answer).toMatchObject({ status: 200, body: 'default action' });
  });

  it('should route by rule, edit a rule, move it and refuse a taken priority', async () => {
    const [listener] = await listListeners();
    const rulesPath = `${LISTENERS}/${listener?.listenerId}/rules`;
    const { url } = await readJson<{ url: string }>(
      await send(`/load-balancers/elbv2/${albName}/url`),
    );
    const redirectRule = {
      name: 'to-docs',
      priority: 10,
      conditions: [
        { field: 'host-header', values: ['docs.example.com'] },
        { field: 'query-string', queryStrings: [{ key: 'v', value: '2' }] },
      ],
      action: {
        type: 'redirect',
        protocol: 'HTTPS',
        host: 'www.example.com',
        port: '443',
        path: '/docs',
        query: '',
        statusCode: 'HTTP_302',
      },
    };
    const { rule } = await readJson<{ rule: RuleSummary }>(
      await send(rulesPath, 'POST', redirectRule),
      201,
    );
    const second = await send(rulesPath, 'POST', {
      priority: 20,
      conditions: [{ field: 'http-header', headerName: 'X-Env', values: ['test'] }],
      action: { ...OK_RESPONSE, statusCode: '418', messageBody: 'header rule' },
    });
    const redirected = await requestUrl(`${url}/?v=2`, { headers: { Host: 'docs.example.com' } });
    const byHeader = await requestUrl(url, { headers: { 'X-Env': 'test' } });
    const taken = await send(rulesPath, 'POST', { ...redirectRule, priority: 20 });

    const updated = await send(`${rulesPath}/${rule.ruleId}`, 'PATCH', {
      name: 'renamed',
      priority: 30,
      conditions: [{ field: 'source-ip', values: ['203.0.113.0/24'] }],
      action: {
        type: 'forward',
        targetGroups: [
          { arn: groupArns[0], weight: 90 },
          { arn: groupArns[1], weight: 10 },
        ],
        stickinessSeconds: 600,
      },
    });
    const { rules } = await readJson<{ rules: RuleSummary[] }>(await send(rulesPath));
    const renamed = await send(`${rulesPath}/${rule.ruleId}`, 'PATCH', { name: 'last' });
    const answered = await send(`${rulesPath}/${rule.ruleId}`, 'PATCH', { action: OK_RESPONSE });
    const { rules: afterRename } = await readJson<{ rules: RuleSummary[] }>(await send(rulesPath));
    const swapped = await send(`${LISTENERS}/${listener?.listenerId}/rule-priorities`, 'PUT', {
      priorities: [
        { ruleId: rules[0]?.ruleId, priority: 30 },
        { ruleId: rules[1]?.ruleId, priority: 20 },
      ],
    });
    const { rules: afterSwap } = await readJson<{ rules: RuleSummary[] }>(await send(rulesPath));
    const onTaken = await send(`${rulesPath.replace(/rules$/, 'rule-priorities')}`, 'PUT', {
      priorities: [{ ruleId: rules[0]?.ruleId, priority: 20 }],
    });

    expect(second.status).toBe(201);
    expect(redirected.status).toBe(302);
    expect(redirected.location).toBe('https://www.example.com/docs');
    expect(byHeader).toMatchObject({ status: 418, body: 'header rule' });
    expect(await readJson(taken, 400)).toMatchObject({ error: { code: 'PriorityInUseException' } });
    expect(updated.status).toBe(204);
    expect([renamed.status, answered.status]).toEqual([204, 204]);
    expect(afterRename[1]).toMatchObject({
      name: 'last',
      priority: '30',
      conditions: rules[1]?.conditions,
      actions: [{ type: 'fixed-response' }],
    });
    expect(rules.map((entry) => entry.priority)).toEqual(['20', '30', 'default']);
    expect(rules[1]).toMatchObject({
      name: 'renamed',
      conditions: [{ field: 'source-ip', values: ['203.0.113.0/24'] }],
      actions: [
        {
          stickinessSeconds: 600,
          targetGroups: [
            { arn: groupArns[0], weight: 90 },
            { arn: groupArns[1], weight: 10 },
          ],
        },
      ],
    });
    expect(swapped.status).toBe(204);
    expect(afterSwap[0]?.name).toBe('last');
    expect(await readJson(onTaken, 400)).toMatchObject({
      error: { code: 'PriorityInUseException', message: 'Another rule has the priority 20.' },
    });
  });

  it('should route by a regular expression and keep it on an edit', async () => {
    const [listener] = await listListeners();
    const rulesPath = `${LISTENERS}/${listener?.listenerId}/rules`;
    const { url } = await readJson<{ url: string }>(
      await send(`/load-balancers/elbv2/${albName}/url`),
    );
    const { rule } = await readJson<{ rule: RuleSummary }>(
      await send(rulesPath, 'POST', {
        priority: 40,
        conditions: [{ field: 'path-pattern', values: ['^/v[0-9]+/items$'], isRegex: true }],
        action: { ...OK_RESPONSE, messageBody: 'by regex' },
      }),
      201,
    );
    const matching = await requestUrl(`${url}/v12/items`);
    const other = await requestUrl(`${url}/vx/items`);
    const renamed = await send(`${rulesPath}/${rule.ruleId}`, 'PATCH', { name: 'versions' });
    const { rules } = await readJson<{ rules: RuleSummary[] }>(await send(rulesPath));
    const deleted = await send(`${rulesPath}/${rule.ruleId}`, 'DELETE');

    expect(matching.body).toBe('by regex');
    expect(other.body).not.toBe('by regex');
    expect(renamed.status).toBe(204);
    expect(rules.find((entry) => entry.ruleId === rule.ruleId)).toMatchObject({
      name: 'versions',
      conditions: [{ field: 'path-pattern', values: ['^/v[0-9]+/items$'], isRegex: true }],
    });
    expect(deleted.status).toBe(204);
  });

  it('should serve HTTPS with an imported certificate, then drop TLS again', async () => {
    const certificate = createTestDomainCertificate(domainName);
    const sniCertificate = createTestDomainCertificate(`sni.${domainName}`);
    const { listener } = await readJson<{ listener: ListenerSummary }>(
      await send(LISTENERS, 'POST', {
        protocol: 'HTTPS',
        port: 443,
        action: { ...OK_RESPONSE, messageBody: 'over TLS' },
        importedCertificate: {
          privateKey: certificate.privateKey,
          certificateBody: certificate.certificate,
        },
      }),
      201,
    );
    const certificatesPath = `${LISTENERS}/${listener.listenerId}/certificates`;
    const added = await send(certificatesPath, 'POST', {
      importedCertificate: {
        privateKey: sniCertificate.privateKey,
        certificateBody: sniCertificate.certificate,
      },
    });
    const { certificates } = await readJson<{ certificates: ListenerCertificate[] }>(
      await send(certificatesPath),
    );
    const { url } = await readJson<{ url: string }>(
      await send(`/load-balancers/elbv2/${albName}/url`),
    );
    const answer = await requestUrl(url.replace('http:', 'https:'), {
      ca: certificate.certificate,
      servername: domainName,
    });
    const removed = await send(`${certificatesPath}/remove`, 'POST', {
      certificateArns: certificates
        .filter((entry) => !entry.isDefault)
        .map((e) => e.certificateArn),
    });
    const moved = await send(`${LISTENERS}/${listener.listenerId}`, 'PATCH', { port: 8444 });
    const afterMove = (await listListeners()).find(
      (candidate) => candidate.listenerId === listener.listenerId,
    );
    const plain = await send(`${LISTENERS}/${listener.listenerId}`, 'PATCH', {
      protocol: 'HTTP',
      port: 8080,
    });
    const listeners = await listListeners();

    expect(listener).toMatchObject({
      protocol: 'HTTPS',
      sslPolicy: 'ELBSecurityPolicy-TLS13-1-2-2021-06',
    });
    expect(added.status).toBe(204);
    expect(certificates.map((entry) => entry.isDefault)).toEqual([true, false]);
    expect(certificates[0]?.certificateArn).toBe(listener.certificateArn);
    expect(answer).toMatchObject({ status: 200, body: 'over TLS' });
    expect(removed.status).toBe(204);
    expect(moved.status).toBe(200);
    expect(afterMove).toMatchObject({
      port: 8444,
      protocol: 'HTTPS',
      sslPolicy: listener.sslPolicy,
      certificateArn: listener.certificateArn,
      defaultActions: listener.defaultActions,
    });
    expect(plain.status).toBe(200);
    expect(listeners[1]).toMatchObject({
      protocol: 'HTTP',
      port: 8080,
      sslPolicy: null,
      certificateArn: null,
    });
  });

  it('should keep the sign-in actions that a listener and a rule got outside Playground', async () => {
    const certificate = createTestDomainCertificate(domainName);
    const { listener } = await readJson<{ listener: ListenerSummary }>(
      await send(LISTENERS, 'POST', {
        protocol: 'HTTPS',
        port: 8443,
        action: OK_RESPONSE,
        importedCertificate: {
          privateKey: certificate.privateKey,
          certificateBody: certificate.certificate,
        },
      }),
      201,
    );
    const listenerPath = `${LISTENERS}/${listener.listenerId}`;
    const forward: Action = { Type: 'forward', Order: 2, TargetGroupArn: groupArns[0] };
    await getElbv2().send(
      new ModifyListenerCommand({
        ListenerArn: listener.arn,
        DefaultActions: [
          forward,
          {
            Type: 'authenticate-oidc',
            Order: 1,
            AuthenticateOidcConfig: {
              Issuer: 'https://idp.example.com',
              AuthorizationEndpoint: 'https://idp.example.com/authorize',
              TokenEndpoint: 'https://idp.example.com/token',
              UserInfoEndpoint: 'https://idp.example.com/userinfo',
              ClientId: 'client',
              ClientSecret: 'secret',
            },
          },
        ],
      }),
    );
    await getElbv2().send(
      new CreateRuleCommand({
        ListenerArn: listener.arn,
        Priority: 10,
        Conditions: [{ Field: 'path-pattern', Values: ['/private/*'] }],
        Actions: [
          forward,
          {
            Type: 'authenticate-cognito',
            Order: 1,
            AuthenticateCognitoConfig: {
              UserPoolArn: 'arn:aws:cognito-idp:us-east-1:000000000000:userpool/us-east-1_example',
              UserPoolClientId: 'client',
              UserPoolDomain: 'example',
            },
          },
        ],
      }),
    );

    const { rules } = await readJson<{ rules: RuleSummary[] }>(await send(`${listenerPath}/rules`));
    const listed = (await listListeners()).find((item) => item.listenerId === listener.listenerId);
    const changedListener = await send(listenerPath, 'PATCH', {
      protocol: 'HTTP',
      port: 8081,
      action: OK_RESPONSE,
    });
    const changedRule = await send(`${listenerPath}/rules/${rules[0]?.ruleId}`, 'PATCH', {
      priority: 20,
      conditions: [{ field: 'path-pattern', values: ['/private/*'] }],
      action: OK_RESPONSE,
    });
    const moved = await send(`${listenerPath}/rule-priorities`, 'PUT', {
      priorities: [{ ruleId: rules[0]?.ruleId, priority: 30 }],
    });
    const stored = await getElbv2().send(new DescribeRulesCommand({ ListenerArn: listener.arn }));
    const removed = await send(listenerPath, 'DELETE');

    expect(listed?.defaultActions.map((action) => action.type)).toEqual([
      'authenticate-oidc',
      'forward',
    ]);
    expect(rules[0]?.actions.map((action) => action.type)).toEqual([
      'authenticate-cognito',
      'forward',
    ]);
    expect(changedListener.status).toBe(400);
    expect(changedRule.status).toBe(400);
    expect(moved.status).toBe(204);
    const actionTypes = (stored.Rules ?? []).map((rule) => [
      rule.Priority,
      (rule.Actions ?? []).map((action) => action.Type).sort(),
    ]);
    expect(actionTypes).toEqual([
      ['30', ['authenticate-cognito', 'forward']],
      ['default', ['authenticate-oidc', 'forward']],
    ]);
    expect(removed.status).toBe(204);
  });

  it('should leave no certificate behind when a listener is refused', async () => {
    const certificate = createTestDomainCertificate(`refused.${domainName}`);
    const before = await findCertificates();

    const response = await send(LISTENERS, 'POST', {
      protocol: 'HTTPS',
      port: 80,
      action: OK_RESPONSE,
      importedCertificate: {
        privateKey: certificate.privateKey,
        certificateBody: certificate.certificate,
      },
    });

    expect(await readJson(response, 409)).toMatchObject({
      error: { code: 'DuplicateListenerException' },
    });
    expect(await findCertificates()).toEqual(before);
  });

  it('should list the security policies', async () => {
    const { sslPolicies } = await readJson<{ sslPolicies: SslPolicySummary[] }>(
      await send('/load-balancers/ssl-policies?type=application'),
    );

    expect(sslPolicies.map((policy) => policy.name)).toContain(
      'ELBSecurityPolicy-TLS13-1-2-2021-06',
    );
  });

  it('should create a Classic Load Balancer with an HTTPS listener', async () => {
    const certificate = createTestDomainCertificate(`classic.${domainName}`);
    const created = await send('/load-balancers/classic', 'POST', {
      name: classicName,
      scheme: 'internal',
      subnetIds: subnetIds.slice(0, 1),
      listeners: [
        {
          protocol: 'HTTPS',
          port: 443,
          instanceProtocol: 'HTTP',
          instancePort: 80,
          importedCertificate: {
            privateKey: certificate.privateKey,
            certificateBody: certificate.certificate,
          },
        },
      ],
      healthCheck: {
        target: 'HTTP:80/',
        interval: 30,
        timeout: 5,
        unhealthyThreshold: 2,
        healthyThreshold: 10,
      },
      attributes: {
        crossZoneLoadBalancing: true,
        connectionDraining: { enabled: false, timeout: 300 },
      },
    });

    expect(await readJson(created, 201)).toMatchObject({
      loadBalancer: {
        listeners: [{ protocol: 'HTTPS', certificateArn: expect.stringContaining('certificate') }],
      },
    });
  });

  it('should change the certificate of a listener of a Classic Load Balancer', async () => {
    const path = `/load-balancers/classic/${classicName}`;
    const other = createTestDomainCertificate(`classic-2.${domainName}`);
    const body = {
      importedCertificate: {
        privateKey: other.privateKey,
        certificateBody: other.certificate,
      },
    };
    const readCertificate = async () =>
      (await readJson<{ loadBalancer: ClassicLoadBalancerDetail }>(await send(path), 200))
        .loadBalancer.listeners[0]?.certificateArn;
    const before = await readCertificate();

    const changed = await send(`${path}/listeners/443/certificate`, 'PUT', body);
    const missing = await send(`${path}/listeners/8443/certificate`, 'PUT', {
      certificateArn: before,
    });

    expect(changed.status).toBe(204);
    expect(missing.status).toBe(404);
    const after = await readCertificate();
    expect(after).toContain('certificate');
    expect(after).not.toBe(before);
  });
});
