import {
  CreateDeploymentCommand,
  DeleteRestApiCommand,
  ImportRestApiCommand,
} from '@aws-sdk/client-api-gateway';
import {
  CloudWatchLogsClient,
  CreateLogGroupCommand,
  DeleteLogGroupCommand,
  FilterLogEventsCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { DescribeSubnetsCommand, EC2Client } from '@aws-sdk/client-ec2';
import {
  CreateListenerCommand,
  CreateLoadBalancerCommand,
  DeleteLoadBalancerCommand,
  DescribeLoadBalancersCommand,
  ElasticLoadBalancingV2Client,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import {
  GetWebACLCommand,
  UpdateWebACLCommand,
  WAFV2Client,
  type WebACL,
} from '@aws-sdk/client-wafv2';
import { afterAll, beforeAll, expect, it, onTestFinished, vi } from 'vitest';
import { loadConfig } from '../../config.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import { invokeDeployedApi, restSdkClient } from '../apigateway/apigateway-live-helpers.js';
import type { WafJson } from './rule-json.js';
import type { SampledRequestDto } from './traffic/sampled-requests.js';
import type { TrafficDto } from './traffic/traffic-metrics.js';
import { withoutMembers } from './waf-common.js';

const SETUP_TIMEOUT_MS = 40_000;
const TEST_TIMEOUT_MS = 60_000;
/** A rate-based rule needs about 10 seconds until it notices the rate. */
const WAIT = { timeout: 40_000, interval: 500 };
const HOUR_MS = 3_600_000;
const RATE_LIMIT = 10;
const OWN_STATUS = 418;
const API_STAGE = 'live';
/** By the test about saves at the same time. */
const CHANGED_MEMBERS = ['Description', 'Rules', 'Capacity'] as const;

const app = liveApp();
const config = loadConfig();
const clients = new ClientFactory(config, new EmulatorConnection(config));
const getWaf = clients.provider('live-waf', (base) => new WAFV2Client(base));
const getEc2 = clients.provider('live-waf-ec2', (base) => new EC2Client(base));
const getElb = clients.provider('live-waf-elb', (base) => new ElasticLoadBalancingV2Client(base));
const getLogs = clients.provider('live-waf-logs', (base) => new CloudWatchLogsClient(base));

const suffix = uniqueName('s').slice(-10);
const name = `pg-waf-live-${suffix}`;
const logGroupName = `aws-waf-logs-${name}`;

let loadBalancer = { arn: '', url: '' };
let webAcl = { id: '', arn: '' };
let ipSet = { id: '', arn: '' };
const webAclPath = (rest = '') => `/web-acls/regional/${name}/${webAcl.id}${rest}`;
const ipSetPath = () => `/ip-sets/regional/${name}/${ipSet.id}`;

async function send<Body = void>(method: string, path: string, body?: unknown): Promise<Body> {
  const response = await app.request(`/api/waf${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  expect(response.ok, `${method} ${path}: ${response.status} ${text}`).toBe(true);
  return (text ? JSON.parse(text) : undefined) as Body;
}

const callShop = (headers: Record<string, string> = {}, path = '/') =>
  fetch(`${loadBalancer.url}${path}`, { headers });

const visibility = (metricName: string) => ({
  SampledRequestsEnabled: true,
  CloudWatchMetricsEnabled: true,
  MetricName: metricName,
});

const headerRule = (ruleName: string, value: string, action: WafJson) => ({
  Name: ruleName,
  Statement: {
    ByteMatchStatement: {
      SearchString: value,
      FieldToMatch: { SingleHeader: { Name: 'x-order-type' } },
      TextTransformations: [{ Priority: 0, Type: 'NONE' }],
      PositionalConstraint: 'EXACTLY',
    },
  },
  Action: action,
  VisibilityConfig: visibility(ruleName),
});

async function readWebAcl(): Promise<{ webAcl: WebACL; lockToken: string | undefined }> {
  const { WebACL: state, LockToken: lockToken } = await getWaf().send(
    new GetWebACLCommand({ Name: name, Id: webAcl.id, Scope: 'REGIONAL' }),
  );
  if (!state) throw new Error('The web ACL is gone.');
  return { webAcl: state, lockToken };
}

async function createLoadBalancer(): Promise<typeof loadBalancer> {
  const { Subnets: subnets = [] } = await getEc2().send(
    new DescribeSubnetsCommand({ Filters: [{ Name: 'default-for-az', Values: ['true'] }] }),
  );
  const { LoadBalancers: created } = await getElb().send(
    new CreateLoadBalancerCommand({
      Name: `pg-waf-${suffix}`,
      Subnets: subnets.slice(0, 2).map(({ SubnetId: id }) => id ?? ''),
    }),
  );
  const arn = created?.[0]?.LoadBalancerArn ?? '';
  await getElb().send(
    new CreateListenerCommand({
      LoadBalancerArn: arn,
      Protocol: 'HTTP',
      Port: 80,
      DefaultActions: [
        {
          Type: 'fixed-response',
          FixedResponseConfig: {
            StatusCode: '200',
            ContentType: 'text/plain',
            MessageBody: 'shop',
          },
        },
      ],
    }),
  );
  await vi.waitFor(async () => {
    const { LoadBalancers: found } = await getElb().send(
      new DescribeLoadBalancersCommand({ LoadBalancerArns: [arn] }),
    );
    expect(found?.[0]?.State?.Code).toBe('active');
  }, WAIT);
  return { arn, url: `http://${created?.[0]?.DNSName}` };
}

/** A REST API that answers GET /order itself, on one stage. */
async function createRestApi(): Promise<{ id: string; stageArn: string; url: string }> {
  const template = { 'application/json': '{"statusCode": 200}' };
  const definition = {
    openapi: '3.0.1',
    info: { title: name, version: '1' },
    paths: {
      '/order': {
        get: {
          responses: { 200: { description: 'OK' } },
          'x-amazon-apigateway-integration': {
            type: 'mock',
            requestTemplates: template,
            responses: { default: { statusCode: '200' } },
          },
        },
      },
    },
  };
  const { id: restApiId = '' } = await restSdkClient().send(
    new ImportRestApiCommand({ body: Buffer.from(JSON.stringify(definition)) }),
  );
  await restSdkClient().send(new CreateDeploymentCommand({ restApiId, stageName: API_STAGE }));
  return {
    id: restApiId,
    stageArn: `arn:aws:apigateway:${config.region}::/restapis/${restApiId}/stages/${API_STAGE}`,
    url: `${config.emulatorEndpoint}/_aws/execute-api/${restApiId}/${API_STAGE}`,
  };
}

describeLive('WAF against the emulator', () => {
  beforeAll(async () => {
    loadBalancer = await createLoadBalancer();
    const created = await send<{ ipSet: typeof ipSet }>('POST', '/ip-sets', {
      name,
      scope: 'REGIONAL',
      description: null,
      addressVersion: 'IPV4',
      addresses: ['192.0.2.0/24'],
    });
    ipSet = created.ipSet;
    webAcl = (
      await send<{ webAcl: typeof webAcl }>('POST', '/web-acls', {
        name,
        scope: 'REGIONAL',
        description: null,
        defaultAction: { Allow: {} },
        cloudWatchMetrics: true,
        sampledRequests: true,
        metricName: name,
        rules: [],
        resources: [{ arn: loadBalancer.arn, webAclArn: null }],
      })
    ).webAcl;
  }, SETUP_TIMEOUT_MS);

  afterAll(async () => {
    // The web ACL can't be deleted while it protects something
    const query = new URLSearchParams({ arn: loadBalancer.arn });
    await send('DELETE', webAclPath(`/resources?${query}`)).catch(() => undefined);
    await getElb()
      .send(new DeleteLoadBalancerCommand({ LoadBalancerArn: loadBalancer.arn }))
      .catch(() => undefined);
    await send('DELETE', webAclPath());
    await send('DELETE', ipSetPath());
    await getLogs()
      .send(new DeleteLogGroupCommand({ logGroupName }))
      .catch(() => undefined);
  }, SETUP_TIMEOUT_MS);

  it(
    'should block a request to a load balancer with an own response, and keep a sample of it',
    async () => {
      await send('PUT', webAclPath('/response-bodies/teapot'), {
        body: { ContentType: 'TEXT_PLAIN', Content: 'No coffee here' },
        loaded: null,
      });
      await send('POST', webAclPath('/rules'), {
        rule: headerRule('block-coffee', 'coffee', {
          Block: { CustomResponse: { ResponseCode: OWN_STATUS, CustomResponseBodyKey: 'teapot' } },
        }),
      });

      await vi.waitFor(async () => {
        const blocked = await callShop({ 'x-order-type': 'coffee' }, '/order?cup=1');
        expect(blocked.status).toBe(OWN_STATUS);
        expect(await blocked.text()).toBe('No coffee here');
      }, WAIT);
      expect((await callShop()).status).toBe(200);

      await vi.waitFor(async () => {
        const { sampledRequests } = await send<{ sampledRequests: SampledRequestDto[] }>(
          'GET',
          webAclPath('/sampled-requests'),
        );
        expect(sampledRequests).toContainEqual(
          expect.objectContaining({
            metricName: 'block-coffee',
            action: 'BLOCK',
            uri: '/order?cup=1',
            responseCode: OWN_STATUS,
          }),
        );
      }, WAIT);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should count the requests above the limit of a rate-based rule',
    async () => {
      await send('POST', webAclPath('/rules'), {
        rule: {
          Name: 'rate',
          Statement: {
            RateBasedStatement: {
              Limit: RATE_LIMIT,
              EvaluationWindowSec: 60,
              AggregateKeyType: 'IP',
            },
          },
          Action: { Count: {} },
          VisibilityConfig: visibility('rate'),
        },
      });

      await vi.waitFor(async () => {
        // One by one: a load balancer of the emulator answers 503 to more than 16 at once
        for (let sent = 0; sent < RATE_LIMIT * 2; sent += 1) {
          expect((await callShop()).status).toBe(200);
        }
        const now = Date.now();
        const query = `startTime=${now - HOUR_MS}&endTime=${now + HOUR_MS}&period=60`;
        const { traffic } = await send<{ traffic: TrafficDto }>(
          'GET',
          webAclPath(`/metrics?${query}`),
        );
        const counted = traffic.rules.find(({ label }) => label === 'rate - CountedRequests');
        expect(counted?.points[0]?.value).toBeGreaterThan(0);
        const allowed = traffic.actions.find(({ id }) => id === 'allowed');
        expect(allowed?.points[0]?.value).toBeGreaterThan(RATE_LIMIT);
      }, WAIT);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should act on an address as soon as the IP set of a rule has it',
    async () => {
      await send('POST', webAclPath('/rules'), {
        rule: {
          Name: 'block-listed-addresses',
          Statement: { IPSetReferenceStatement: { ARN: ipSet.arn } },
          Action: { Block: {} },
          VisibilityConfig: visibility('block-listed-addresses'),
        },
      });
      expect((await callShop()).status).toBe(200);

      const others = ['192.0.2.0/24'];
      const local = '127.0.0.1/32';
      const change = (addresses: string[], loaded: string[]) =>
        send('PATCH', ipSetPath(), {
          description: null,
          addresses,
          loaded: { description: null, addresses: loaded },
        });
      await change([...others, local], others);
      await vi.waitFor(async () => expect((await callShop()).status).toBe(403), WAIT);

      await change(others, [...others, local]);
      await vi.waitFor(async () => expect((await callShop()).status).toBe(200), WAIT);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should block a request to a stage of a REST API, and keep a sample of it',
    async () => {
      const restApi = await createRestApi();
      onTestFinished(async () => {
        await restSdkClient().send(new DeleteRestApiCommand({ restApiId: restApi.id }));
      });
      const callApi = (orderType: string) =>
        invokeDeployedApi(`${restApi.url}/order?size=2`, {
          headers: { 'x-order-type': orderType },
        });
      await send('POST', webAclPath('/rules'), {
        rule: headerRule('block-juice', 'juice', { Block: {} }),
      });
      expect((await callApi('juice')).status).toBe(200);

      await send('POST', webAclPath('/resources'), {
        resources: [{ arn: restApi.stageArn, webAclArn: null }],
      });

      await vi.waitFor(async () => expect((await callApi('juice')).status).toBe(403), WAIT);
      expect((await callApi('water')).status).toBe(200);
      await vi.waitFor(async () => {
        const { sampledRequests } = await send<{ sampledRequests: SampledRequestDto[] }>(
          'GET',
          webAclPath('/sampled-requests'),
        );
        expect(sampledRequests).toContainEqual(
          expect.objectContaining({
            metricName: 'block-juice',
            action: 'BLOCK',
            uri: `/${API_STAGE}/order?size=2`,
          }),
        );
      }, WAIT);
      const query = new URLSearchParams({ arn: restApi.stageArn });
      await send('DELETE', webAclPath(`/resources?${query}`));
      expect((await callApi('juice')).status).toBe(200);
    },
    TEST_TIMEOUT_MS,
  );

  it('should keep the settings that no form shows, and the changes of others', async () => {
    const { webAcl: before, lockToken } = await readWebAcl();
    await getWaf().send(
      new UpdateWebACLCommand({
        Name: name,
        Id: webAcl.id,
        Scope: 'REGIONAL',
        LockToken: lockToken,
        DefaultAction: before.DefaultAction,
        VisibilityConfig: before.VisibilityConfig,
        Rules: before.Rules,
        CustomResponseBodies: before.CustomResponseBodies,
        TokenDomains: ['example.com'],
        CaptchaConfig: { ImmunityTimeProperty: { ImmunityTime: 600 } },
        AssociationConfig: {
          RequestBody: { API_GATEWAY: { DefaultSizeInspectionLimit: 'KB_32' } },
        },
        DataProtectionConfig: {
          DataProtections: [
            {
              Field: { FieldType: 'SINGLE_HEADER', FieldKeys: ['authorization'] },
              Action: 'HASH',
            },
          ],
        },
      }),
    );
    const { webAcl: stored } = await readWebAcl();

    // Three forms that were opened at the same time and are saved at the same time
    await Promise.all([
      send('PATCH', webAclPath(), {
        settings: { description: 'For the shop' },
        loaded: { description: null },
      }),
      send('PATCH', webAclPath(), {
        settings: { ruleVisibility: { rate: { sampledRequests: false } } },
        loaded: { ruleVisibility: { rate: { sampledRequests: true } } },
      }),
      send('POST', webAclPath('/rules'), {
        rule: headerRule('count-tea', 'tea', { Count: {} }),
      }),
    ]);

    const { webAcl: after } = await readWebAcl();
    const others = withoutMembers(after, CHANGED_MEMBERS);
    const { Rules: rules = [] } = after;
    const { Rules: storedRules = [] } = stored;
    expect(after.Description).toBe('For the shop');
    expect(others).toEqual(withoutMembers(stored, CHANGED_MEMBERS));
    expect(others.DataProtectionConfig?.DataProtections).toHaveLength(1);
    expect(rules.filter(({ Name }) => Name !== 'count-tea')).toEqual(
      storedRules.map((rule) =>
        rule.Name === 'rate'
          ? {
              ...rule,
              VisibilityConfig: { ...rule.VisibilityConfig, SampledRequestsEnabled: false },
            }
          : rule,
      ),
    );
    expect(rules).toHaveLength(storedRules.length + 1);
  });

  it(
    'should send the logs of the requests that a filter keeps, without the redacted fields',
    async () => {
      await getLogs().send(new CreateLogGroupCommand({ logGroupName }));
      const destinationArn = `arn:aws:logs:${config.region}:000000000000:log-group:${logGroupName}`;
      await send('PUT', webAclPath('/logging'), {
        settings: {
          destinationArn,
          redactedFields: [{ QueryString: {} }],
          filter: {
            DefaultBehavior: 'DROP',
            Filters: [
              {
                Behavior: 'KEEP',
                Requirement: 'MEETS_ANY',
                Conditions: [{ ActionCondition: { Action: 'BLOCK' } }],
              },
            ],
          },
        },
        loaded: null,
      });

      await callShop({}, '/allowed');
      await callShop({ 'x-order-type': 'coffee' }, '/blocked?token=secret');

      const messages = await vi.waitFor(async () => {
        const { events = [] } = await getLogs().send(new FilterLogEventsCommand({ logGroupName }));
        expect(events.length).toBeGreaterThan(0);
        return events.map(({ message = '' }) => message);
      }, WAIT);
      expect(messages).toHaveLength(1);
      expect(JSON.parse(messages[0] ?? '')).toMatchObject({
        action: 'BLOCK',
        terminatingRuleId: 'block-coffee',
        httpRequest: { uri: '/blocked', args: 'REDACTED' },
      });
      await send('DELETE', webAclPath('/logging'));
    },
    TEST_TIMEOUT_MS,
  );
});
