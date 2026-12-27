import { AmplifyClient, UpdateAppCommand, UpdateBranchCommand } from '@aws-sdk/client-amplify';
import { DeleteAlarmsCommand, CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import {
  DeleteTopicCommand,
  ListTopicsCommand,
  SNSClient,
  SubscribeCommand,
} from '@aws-sdk/client-sns';
import {
  CreateIPSetCommand,
  CreateWebACLCommand,
  DeleteIPSetCommand,
  DeleteWebACLCommand,
  GetIPSetCommand,
  GetWebACLCommand,
  ListIPSetsCommand,
  UpdateWebACLCommand,
  WAFV2Client,
  type Rule,
  type WebACL,
} from '@aws-sdk/client-wafv2';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../config.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import type { AppDto, BranchDto } from './amplify-mappers.js';
import type { AccessControlDto } from './hosting/access-control-service.js';
import type { DomainDto } from './hosting/domains-service.js';
import type { FirewallDto, WebAclSummaryDto } from './hosting/firewall-service.js';
import type { NotificationDto } from './hosting/notifications-service.js';
import type { AlarmTopicDto, AmplifyAlarmDto } from './monitoring/alarms-service.js';

const APP_PREFIX = 'lc-amp-host';
const ALARM_PREFIX = 'lc-amp-alarm';
const FEATURE_BRANCH = 'feature/lc-amp';
const DOMAIN_POLL_MS = 250;
const DOMAIN_POLL_ATTEMPTS = 40;
const HTTP_NOT_IMPLEMENTED = 501;

const app = liveApp();
const config = loadConfig();
const factory = new ClientFactory(config, new EmulatorConnection(config));
const sns = factory.provider('lc-amp-sns', (baseConfig) => new SNSClient(baseConfig));
const cloudwatch = factory.provider('lc-amp-cw', (baseConfig) => new CloudWatchClient(baseConfig));
const amplify = factory.provider('lc-amp', (baseConfig) => new AmplifyClient(baseConfig));
const waf = factory.provider('lc-amp-waf', (baseConfig) => new WAFV2Client(baseConfig));
const createdAppIds: string[] = [];
const createdAlarmNames: string[] = [];
let appId = '';

interface ErrorBody {
  error?: { code: string; message: string };
}

async function send<Body>(
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<{ status: number; body: Body & ErrorBody }> {
  const response = await app.request(`/api/amplify${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : {}) as Body & ErrorBody };
}

function branchPath(branchName: string): string {
  return `/apps/${appId}/branches/${encodeURIComponent(branchName)}`;
}

async function topicArnsStartingWith(prefix: string): Promise<string[]> {
  const arns: string[] = [];
  let nextToken: string | undefined;
  do {
    const page = await sns().send(new ListTopicsCommand({ NextToken: nextToken }));
    for (const topic of page.Topics ?? []) {
      const arn = topic.TopicArn ?? '';
      if (arn.slice(arn.lastIndexOf(':') + 1).startsWith(prefix)) arns.push(arn);
    }
    nextToken = page.NextToken;
  } while (nextToken);
  return arns;
}

async function waitForDomainStatus(domainName: string, status: string): Promise<DomainDto> {
  for (let attempt = 0; attempt < DOMAIN_POLL_ATTEMPTS; attempt++) {
    const { body } = await send<{ domain: DomainDto }>(`/apps/${appId}/domains/${domainName}`);
    if (body.domain.domainStatus === status) return body.domain;
    await new Promise((resolve) => setTimeout(resolve, DOMAIN_POLL_MS));
  }
  throw new Error(`The domain ${domainName} never reached ${status}.`);
}

describeLive('Amplify hosting, monitoring and settings (live)', () => {
  beforeAll(async () => {
    const created = await send<{ app: AppDto }>('/apps', 'POST', { name: uniqueName(APP_PREFIX) });
    expect(created.status).toBe(201);
    appId = created.body.app.appId;
    createdAppIds.push(appId);
    for (const branchName of ['main', FEATURE_BRANCH]) {
      const branch = await send(`/apps/${appId}/branches`, 'POST', { branchName });
      expect(branch.status).toBe(201);
    }
  });

  afterAll(async () => {
    for (const id of createdAppIds) {
      await send(`/apps/${id}/firewall`, 'DELETE');
      await send(`/apps/${id}/notifications`, 'PUT', { notifications: [] });
      for (const arn of await topicArnsStartingWith(`amplify-${id}`)) {
        await sns().send(new DeleteTopicCommand({ TopicArn: arn }));
      }
      await send(`/apps/${id}`, 'DELETE');
    }
    if (createdAlarmNames.length > 0) {
      await cloudwatch().send(new DeleteAlarmsCommand({ AlarmNames: createdAlarmNames }));
    }
  });

  it('should round-trip rewrite and redirect rules and refuse an unknown status', async () => {
    const customRules = [
      { source: '/old', target: '/new', status: '301' },
      { source: '/<*>', target: '/index.html', status: '404-200', condition: null },
      { source: '/us', target: '/us.html', status: '200', condition: '<US>' },
    ];

    const saved = await send<{ app: AppDto }>(`/apps/${appId}/custom-rules`, 'PUT', {
      customRules,
    });
    const refused = await send(`/apps/${appId}/custom-rules`, 'PUT', {
      customRules: [{ source: '/a', target: '/b', status: '418' }],
    });
    const read = await send<{ app: AppDto }>(`/apps/${appId}`);

    expect(saved.status).toBe(200);
    expect(read.body.app.customRules).toEqual([
      { source: '/old', target: '/new', status: '301', condition: null },
      { source: '/<*>', target: '/index.html', status: '404-200', condition: null },
      { source: '/us', target: '/us.html', status: '200', condition: '<US>' },
    ]);
    expect(refused.status).toBe(400);
  });

  it('should tell when the custom headers cannot be read as rules', async () => {
    const path = `/apps/${appId}/custom-headers`;

    const unreadable = await send(path, 'PUT', { customHeaders: 'customHeaders: [' });
    const cleared = await send(path, 'PUT', { customHeaders: '' });

    expect(unreadable.body).toEqual({ customHeaders: 'customHeaders: [', isReadable: false });
    expect(cleared.body).toEqual({ customHeaders: '', isReadable: true });
  });

  it('should render custom headers as customHttp.yml that saves again unchanged', async () => {
    const yaml = [
      'customHeaders:',
      "  - pattern: '**/*'",
      '    headers:',
      "      - key: 'Strict-Transport-Security'",
      "        value: 'max-age=31536000; includeSubDomains'",
      '      - key: X-Note',
      '        value: "it\'s fine"',
      '',
    ].join('\n');

    const saved = await send<{ customHeaders: string }>(`/apps/${appId}/custom-headers`, 'PUT', {
      customHeaders: yaml,
    });
    const resaved = await send<{ customHeaders: string }>(`/apps/${appId}/custom-headers`, 'PUT', {
      customHeaders: saved.body.customHeaders,
    });
    const read = await send<{ customHeaders: string }>(`/apps/${appId}/custom-headers`);

    expect(saved.body.customHeaders).toBe(
      [
        'customHeaders:',
        "  - pattern: '**/*'",
        '    headers:',
        "      - key: 'Strict-Transport-Security'",
        "        value: 'max-age=31536000; includeSubDomains'",
        "      - key: 'X-Note'",
        "        value: 'it''s fine'",
        '',
      ].join('\n'),
    );
    expect(resaved.body.customHeaders).toBe(saved.body.customHeaders);
    expect(read.body.customHeaders).toBe(saved.body.customHeaders);
  });

  it('should refuse to replace rules and headers that changed elsewhere', async () => {
    // Arrange
    const { body: opened } = await send<{ app: AppDto }>(`/apps/${appId}`);
    const { body: headers } = await send<{ customHeaders: string }>(
      `/apps/${appId}/custom-headers`,
    );
    const elsewhere = { source: '/lc-amp', target: '/else' };
    await amplify().send(
      new UpdateAppCommand({
        appId,
        customRules: [elsewhere],
        customHeaders:
          "customHeaders:\n  - pattern: '/x'\n    headers:\n      - key: a\n        value: b\n",
      }),
    );
    const added = { source: '/first', target: '/one', status: '301' };
    const saveRules = (customRules: unknown[], loaded: AppDto) =>
      send<{ app: AppDto }>(`/apps/${appId}/custom-rules`, 'PUT', {
        customRules,
        loaded: { customRules: loaded.customRules },
      });

    // Act
    const outdatedRules = await saveRules([added], opened.app);
    const outdatedHeaders = await send(`/apps/${appId}/custom-headers`, 'PUT', {
      customHeaders: '',
      loaded: headers,
    });
    const { body: current } = await send<{ app: AppDto }>(`/apps/${appId}`);
    const saved = await saveRules([added, ...current.app.customRules], current.app);

    // Assert
    expect(outdatedRules.status).toBe(409);
    expect(outdatedHeaders.status).toBe(409);
    // A stored rule without a status does not block the change of another one
    expect(saved.body.app.customRules).toEqual([
      { ...added, condition: null },
      { ...elsewhere, status: null, condition: null },
    ]);
  });

  it('should keep cookies in the cache key when the cache config is AMPLIFY_MANAGED', async () => {
    const saved = await send<{ app: AppDto }>(`/apps/${appId}/cache`, 'PUT', {
      cacheConfigType: 'AMPLIFY_MANAGED',
    });

    expect(saved.body.app.cacheConfigType).toBe('AMPLIFY_MANAGED');
  });

  it('should turn a branch password on, keep it without a new one, and turn it off', async () => {
    const restricted = await send<{ accessControl: AccessControlDto }>(
      `/apps/${appId}/access`,
      'PUT',
      {
        allBranches: false,
        branches: [{ branchName: 'main', restricted: true, username: 'lc', password: 'secret' }],
      },
    );
    const kept = await send<{ accessControl: AccessControlDto }>(`/apps/${appId}/access`, 'PUT', {
      allBranches: false,
      branches: [{ branchName: 'main', restricted: true }],
    });
    const refused = await send(`/apps/${appId}/access`, 'PUT', {
      allBranches: false,
      branches: [{ branchName: FEATURE_BRANCH, restricted: true }],
    });
    const publicAgain = await send<{ accessControl: AccessControlDto }>(
      `/apps/${appId}/access`,
      'PUT',
      { allBranches: false, branches: [{ branchName: 'main', restricted: false }] },
    );

    const mainOf = (dto: AccessControlDto) =>
      dto.branches.find((branch) => branch.branchName === 'main');
    expect(mainOf(restricted.body.accessControl)).toEqual({
      branchName: 'main',
      restricted: true,
      hasCredentials: true,
    });
    expect(mainOf(kept.body.accessControl)?.restricted).toBe(true);
    expect(refused.status).toBe(400);
    expect(mainOf(publicAgain.body.accessControl)?.restricted).toBe(false);
    expect(JSON.stringify(restricted.body)).not.toContain('secret');
  });

  it('should protect every branch with the app password and clear branch credentials', async () => {
    const appWide = await send<{ accessControl: AccessControlDto }>(
      `/apps/${appId}/access`,
      'PUT',
      { allBranches: true, setting: { restricted: true, username: 'all', password: 'secret2' } },
    );
    const off = await send<{ accessControl: AccessControlDto }>(`/apps/${appId}/access`, 'PUT', {
      allBranches: true,
      setting: { restricted: false },
    });

    expect(appWide.body.accessControl.allBranches).toBe(true);
    expect(appWide.body.accessControl.appHasCredentials).toBe(true);
    expect(appWide.body.accessControl.branches.every((branch) => !branch.hasCredentials)).toBe(
      true,
    );
    expect(off.body.accessControl.allBranches).toBe(false);
  });

  it('should refuse to undo an access setting that changed elsewhere', async () => {
    // Arrange
    const opened = await send<{ accessControl: AccessControlDto }>(`/apps/${appId}/access`);
    const loaded = opened.body.accessControl;
    await amplify().send(
      new UpdateBranchCommand({
        appId,
        branchName: 'main',
        enableBasicAuth: true,
        basicAuthCredentials: Buffer.from('else:where').toString('base64'),
      }),
    );

    // Act
    const other = await send<{ accessControl: AccessControlDto }>(`/apps/${appId}/access`, 'PUT', {
      allBranches: false,
      branches: [
        { branchName: FEATURE_BRANCH, restricted: true, username: 'lc', password: 'secret3' },
      ],
      loaded,
    });
    const outdated = await send(`/apps/${appId}/access`, 'PUT', {
      allBranches: true,
      setting: { restricted: false },
      loaded,
    });
    const again = await send(`/apps/${appId}/access`, 'PUT', {
      allBranches: true,
      setting: { restricted: false },
      loaded: other.body.accessControl,
    });

    // Assert
    expect(other.body.accessControl.branches.map((branch) => branch.restricted)).toEqual([
      true,
      true,
    ]);
    expect(outdated.status).toBe(409);
    expect(again.status).toBe(200);
  });

  it('should keep an email and a queue that were added to a topic elsewhere', async () => {
    // Arrange
    const row = (email: string) => ({ branch: null, email });
    await send(`/apps/${appId}/notifications`, 'PUT', {
      notifications: [row('opened@example.com')],
    });
    const [topicArn] = await topicArnsStartingWith(`amplify-${appId}`);
    await sns().send(
      new SubscribeCommand({ TopicArn: topicArn, Protocol: 'email', Endpoint: 'else@example.com' }),
    );
    const loaded = { notifications: [row('opened@example.com')] };

    // Act
    const saved = await send<{ notifications: NotificationDto[] }>(
      `/apps/${appId}/notifications`,
      'PUT',
      { notifications: [row('new@example.com')], loaded },
    );
    const emails = saved.body.notifications.map((notification) => notification.email).sort();
    const outdated = await send(`/apps/${appId}/notifications`, 'PUT', {
      notifications: [row('edited@example.com')],
      loaded,
    });
    await sns().send(
      new SubscribeCommand({
        TopicArn: topicArn,
        Protocol: 'sqs',
        Endpoint: 'arn:aws:sqs:us-east-1:000000000000:lc-amp-builds',
      }),
    );
    const refused = await send(`/apps/${appId}/notifications`, 'PUT', { notifications: [] });
    await sns().send(new DeleteTopicCommand({ TopicArn: topicArn }));

    // Assert
    expect(emails).toEqual(['else@example.com', 'new@example.com']);
    expect(outdated.status).toBe(409);
    expect(refused.status).toBe(400);
  });

  it('should add and remove build notifications on per-scope topics', async () => {
    const added = await send<{ notifications: NotificationDto[] }>(
      `/apps/${appId}/notifications`,
      'PUT',
      {
        notifications: [
          { branch: null, email: 'all@example.com' },
          { branch: 'main', email: 'main&co@example.com' },
          { branch: FEATURE_BRANCH, email: 'feature@example.com' },
        ],
      },
    );
    const branchesAfterAdd = await send<{ branches: BranchDto[] }>(`/apps/${appId}/branches`);
    const removed = await send<{ notifications: NotificationDto[] }>(
      `/apps/${appId}/notifications`,
      'PUT',
      { notifications: [{ branch: 'main', email: 'main&co@example.com' }] },
    );
    const branchesAfterRemove = await send<{ branches: BranchDto[] }>(`/apps/${appId}/branches`);
    const cleared = await send<{ notifications: NotificationDto[] }>(
      `/apps/${appId}/notifications`,
      'PUT',
      { notifications: [] },
    );

    // All branches first, then the branches in ListBranches order (by name)
    expect(added.body.notifications).toEqual([
      { branch: null, email: 'all@example.com', status: 'Pending confirmation' },
      { branch: FEATURE_BRANCH, email: 'feature@example.com', status: 'Pending confirmation' },
      { branch: 'main', email: 'main&co@example.com', status: 'Pending confirmation' },
    ]);
    expect(branchesAfterAdd.body.branches.every((branch) => branch.enableNotification)).toBe(true);
    expect(removed.body.notifications).toEqual([
      { branch: 'main', email: 'main&co@example.com', status: 'Pending confirmation' },
    ]);
    const notifiedAfterRemove = branchesAfterRemove.body.branches
      .filter((branch) => branch.enableNotification)
      .map((branch) => branch.branchName);
    expect(notifiedAfterRemove).toEqual(['main']);
    expect(cleared.body.notifications).toEqual([]);
    expect(await topicArnsStartingWith(`amplify-${appId}`)).toEqual([]);
  });

  it('should add a domain that ends FAILED, with its root redirect, and delete it', async () => {
    const domainName = `${uniqueName('lc-amp')}.example.com`;

    const created = await send<{ domain: DomainDto }>(`/apps/${appId}/domains`, 'POST', {
      domainName,
      subDomains: [
        { prefix: '', branchName: 'main' },
        { prefix: 'www', branchName: 'main' },
      ],
      redirectRootToWww: true,
    });
    const failed = await waitForDomainStatus(domainName, 'FAILED');
    const listed = await send<{ domains: DomainDto[] }>(`/apps/${appId}/domains`);
    const edited = await send(`/apps/${appId}/domains/${domainName}`, 'PUT', {
      subDomains: [{ prefix: 'www', branchName: 'main' }],
    });
    const deleted = await send(`/apps/${appId}/domains/${domainName}`, 'DELETE');
    const missing = await send(`/apps/${appId}/domains/${domainName}`);

    expect(created.status).toBe(201);
    expect(failed.statusReason).toContain('additional verification');
    expect(failed.subDomains.map((subDomain) => [subDomain.url, subDomain.redirectsTo])).toEqual([
      [`https://${domainName}`, `https://www.${domainName}`],
      [`https://www.${domainName}`, null],
    ]);
    expect(listed.body.domains.map((domain) => domain.domainName)).toContain(domainName);
    expect(edited.status).toBe(HTTP_NOT_IMPLEMENTED);
    expect(deleted.status).toBe(204);
    expect(missing.status).toBe(404);
  });

  it('should refuse a domain for a branch that does not exist', async () => {
    const refused = await send(`/apps/${appId}/domains`, 'POST', {
      domainName: `${uniqueName('lc-amp')}.example.com`,
      subDomains: [{ prefix: 'www', branchName: 'nope' }],
    });

    expect(refused.status).toBe(400);
  });

  it('should create an alarm with a new topic, list it and delete it', async () => {
    const alarmName = uniqueName(ALARM_PREFIX);
    createdAlarmNames.push(alarmName);

    const created = await send<{ alarm: AmplifyAlarmDto }>(`/apps/${appId}/alarms`, 'POST', {
      alarmName,
      metricName: 'Latency',
      comparisonOperator: 'GreaterThanOrEqualToThreshold',
      threshold: 1,
      evaluationPeriods: 1,
      period: 60,
      notification: { type: 'NEW', emails: ['alarm@example.com'] },
    });
    const duplicate = await send(`/apps/${appId}/alarms`, 'POST', {
      alarmName,
      metricName: 'Requests',
      comparisonOperator: 'GreaterThanThreshold',
      threshold: 1,
      evaluationPeriods: 1,
      period: 60,
      notification: { type: 'EXISTING', topicArn: created.body.alarm.alarmActions[0] },
    });
    const listed = await send<{ alarms: AmplifyAlarmDto[] }>(`/apps/${appId}/alarms`);
    const topics = await send<{ topics: AlarmTopicDto[] }>(`/apps/${appId}/alarm-topics`);
    const deleted = await send(`/apps/${appId}/alarms`, 'DELETE', { alarmNames: [alarmName] });
    const afterDelete = await send<{ alarms: AmplifyAlarmDto[] }>(`/apps/${appId}/alarms`);

    expect(created.status).toBe(201);
    expect(created.body.alarm).toMatchObject({
      alarmName,
      metricName: 'Latency',
      statistic: 'Average',
      state: 'INSUFFICIENT_DATA',
    });
    expect(duplicate.status).toBe(409);
    expect(listed.body.alarms.map((alarm) => alarm.alarmName)).toEqual([alarmName]);
    expect(topics.body.topics.map((topic) => topic.topicArn)).toContain(
      created.body.alarm.alarmActions[0],
    );
    expect(deleted.status).toBe(204);
    expect(afterDelete.body.alarms).toEqual([]);
  });

  it('should associate a firewall, update its IP protection and remove it', async () => {
    const created = await send<{ firewall: FirewallDto }>(`/apps/${appId}/firewall`, 'POST', {
      source: 'NEW',
      amplifyRecommended: true,
      restrictDefaultDomain: true,
      ipProtection: { action: 'ALLOW', addresses: ['192.0.2.0/24', '2001:db8::/32'] },
      countryProtection: { action: 'BLOCK', countryCodes: ['KP'] },
    });
    const updated = await send<{ firewall: FirewallDto }>(`/apps/${appId}/firewall`, 'PUT', {
      source: 'NEW',
      amplifyRecommended: false,
      restrictDefaultDomain: false,
      ipProtection: { action: 'BLOCK', addresses: ['198.51.100.0/24'] },
      countryProtection: null,
    });
    const webAcls = await send<{ webAcls: WebAclSummaryDto[] }>(`/apps/${appId}/web-acls`);
    const removed = await send(`/apps/${appId}/firewall`, 'DELETE');
    const afterRemove = await send<{ firewall: FirewallDto }>(`/apps/${appId}/firewall`);
    const webAclsAfterRemove = await send<{ webAcls: WebAclSummaryDto[] }>(
      `/apps/${appId}/web-acls`,
    );

    expect(created.status).toBe(201);
    expect(created.body.firewall.webAcl).toMatchObject({
      name: `amplify-${appId}`,
      managedByPlayground: true,
    });
    // WAF answers IPv6 ranges written out in full
    expect(created.body.firewall.settings).toEqual({
      amplifyRecommended: true,
      restrictDefaultDomain: true,
      ipProtection: {
        action: 'ALLOW',
        addresses: ['192.0.2.0/24', '2001:0db8:0000:0000:0000:0000:0000:0000/32'],
      },
      countryProtection: { action: 'BLOCK', countryCodes: ['KP'] },
    });
    expect(updated.body.firewall.settings).toEqual({
      amplifyRecommended: false,
      restrictDefaultDomain: false,
      ipProtection: { action: 'BLOCK', addresses: ['198.51.100.0/24'] },
      countryProtection: null,
    });
    expect(webAcls.body.webAcls.map((webAcl) => webAcl.name)).toContain(`amplify-${appId}`);
    expect(removed.status).toBe(200);
    expect(afterRemove.body.firewall.webAcl).toBeNull();
    expect(webAclsAfterRemove.body.webAcls.map((webAcl) => webAcl.name)).not.toContain(
      `amplify-${appId}`,
    );
  });

  const NO_PROTECTIONS = {
    amplifyRecommended: false,
    restrictDefaultDomain: false,
    ipProtection: null,
    countryProtection: null,
  };
  const FIREWALL_METRICS = {
    SampledRequestsEnabled: false,
    CloudWatchMetricsEnabled: false,
    MetricName: 'lc-amp-foreign',
  };

  /** What the form sends back of the firewall that it was opened with. */
  function loadedFrom({ webAcl, settings, rules }: FirewallDto) {
    return {
      webAclArn: webAcl?.arn,
      settings,
      ownRules: Object.fromEntries(rules.map(({ name, fingerprint }) => [name, fingerprint])),
    };
  }

  /** The IP sets that Playground made for the app. */
  async function listAppIpSets() {
    const { IPSets } = await waf().send(new ListIPSetsCommand({ Scope: 'CLOUDFRONT', Limit: 100 }));
    return (IPSets ?? []).filter(({ Name }) => Name?.startsWith(`amplify-${appId}-`));
  }

  /** Deletes a web ACL that "Remove firewall" kept, and the IP sets that stayed with it. */
  async function deleteKeptWebAcl(webAclKey: {
    Name: string | undefined;
    Id: string | undefined;
    Scope: 'CLOUDFRONT';
  }) {
    const { LockToken } = await waf().send(new GetWebACLCommand(webAclKey));
    await waf().send(new DeleteWebACLCommand({ ...webAclKey, LockToken }));
    for (const { Name, Id } of await listAppIpSets()) {
      const ipSetKey = { Name, Id, Scope: 'CLOUDFRONT' as const };
      const ipSet = await waf().send(new GetIPSetCommand(ipSetKey));
      await waf().send(new DeleteIPSetCommand({ ...ipSetKey, LockToken: ipSet.LockToken }));
    }
  }

  /** The app's firewall with these protections, and rules that somebody added in WAF. */
  async function openFirewallWith(settings: object, foreignRules: Rule[]) {
    const path = `/apps/${appId}/firewall`;
    const created = await send<{ firewall: FirewallDto }>(path, 'POST', {
      source: 'NEW',
      ...NO_PROTECTIONS,
      ...settings,
    });
    const { webAcl } = created.body.firewall;
    const webAclKey = { Name: webAcl?.name, Id: webAcl?.id, Scope: 'CLOUDFRONT' as const };
    const readAcl = () => waf().send(new GetWebACLCommand(webAclKey));
    const { WebACL: stored, LockToken } = await readAcl();
    const lastPriority = foreignRules.length;
    const ownRules = (stored?.Rules ?? []).map((rule) => ({
      ...rule,
      Priority: (rule.Priority ?? 0) + lastPriority,
    }));
    await waf().send(
      new UpdateWebACLCommand({
        ...webAclKey,
        LockToken,
        DefaultAction: stored?.DefaultAction,
        VisibilityConfig: stored?.VisibilityConfig,
        Rules: [...foreignRules, ...ownRules],
      }),
    );
    const read = async () => (await send<{ firewall: FirewallDto }>(path)).body.firewall;
    return {
      read,
      readRules: async () => (await readAcl()).WebACL?.Rules ?? [],
      /** Saves one switch, from the state that a page opened now shows. */
      save: async (change: object) =>
        send<{ firewall: FirewallDto }>(path, 'PUT', {
          source: 'NEW',
          ...change,
          loaded: loadedFrom(await read()),
        }),
      cleanUp: async () => {
        await send(path, 'DELETE');
        await deleteKeptWebAcl(webAclKey);
      },
    };
  }

  it('should never change or delete a rule group that somebody else added', async () => {
    // Arrange: two groups of the recommended protection under other names
    const group = { VendorName: 'AWS', Name: 'AWSManagedRulesCommonRuleSet' };
    const foreignRules: Rule[] = [
      {
        Name: 'lc-amp-common-test',
        Priority: 0,
        OverrideAction: { Count: {} },
        Statement: { ManagedRuleGroupStatement: group },
        VisibilityConfig: FIREWALL_METRICS,
      },
      {
        Name: 'lc-amp-common-germany',
        Priority: 1,
        OverrideAction: { None: {} },
        Statement: {
          ManagedRuleGroupStatement: {
            ...group,
            ScopeDownStatement: { GeoMatchStatement: { CountryCodes: ['DE'] } },
          },
        },
        VisibilityConfig: FIREWALL_METRICS,
      },
    ];
    const firewall = await openFirewallWith({}, foreignRules);

    // Act
    const opened = await firewall.read();
    const on = await firewall.save({ amplifyRecommended: true });
    const rulesOn = await firewall.readRules();
    const off = await firewall.save({ amplifyRecommended: false });
    const rulesOff = await firewall.readRules();
    await firewall.cleanUp();

    // Assert
    expect(opened.settings.amplifyRecommended).toBe(false);
    expect([on.status, on.body.firewall.settings.amplifyRecommended]).toEqual([200, true]);
    expect(rulesOn.slice(0, 2)).toEqual(foreignRules);
    expect(rulesOn.slice(2).map((rule) => [rule.Name, rule.OverrideAction])).toEqual([
      ['AWS-AWSManagedRulesAmazonIpReputationList', { None: {} }],
      ['AWS-AWSManagedRulesCommonRuleSet', { None: {} }],
      ['AWS-AWSManagedRulesKnownBadInputsRuleSet', { None: {} }],
    ]);
    expect([off.status, off.body.firewall.settings.amplifyRecommended]).toEqual([200, false]);
    expect(rulesOff).toEqual(foreignRules);
  });

  it('should keep the web ACL and its IP sets when one of its rules was changed in WAF', async () => {
    // Arrange: somebody lets Playground's rule only count
    const changedRule: Rule = {
      Name: 'CountryProtection',
      Priority: 0,
      Action: { Count: {} },
      Statement: { GeoMatchStatement: { CountryCodes: ['DE'] } },
      VisibilityConfig: FIREWALL_METRICS,
    };
    const firewall = await openFirewallWith(
      { ipProtection: { action: 'BLOCK', addresses: ['192.0.2.0/24'] } },
      [changedRule],
    );
    const rulesBefore = await firewall.readRules();

    // Act
    const removed = await send(`/apps/${appId}/firewall`, 'DELETE');
    const afterRemove = await firewall.read();
    const rulesAfter = await firewall.readRules();
    const ipSetNames = (await listAppIpSets()).map(({ Name }) => Name);
    await firewall.cleanUp();

    // Assert
    expect(removed.status).toBe(200);
    expect(afterRemove.webAcl).toBeNull();
    expect(rulesBefore).toHaveLength(2);
    expect(rulesAfter).toEqual(rulesBefore);
    expect(ipSetNames).toEqual([`amplify-${appId}-ipv4`]);
    expect(await listAppIpSets()).toEqual([]);
  });

  const APP_IP_PROTECTION = { ipProtection: { action: 'BLOCK', addresses: ['192.0.2.0/24'] } };

  it('should never change the addresses of an IP set that rules of somebody else use', async () => {
    // Arrange: another web ACL uses the IP set of the firewall
    const path = `/apps/${appId}/firewall`;
    const readAddresses = async (key: { Name?: string; Id?: string } | undefined) => {
      const { IPSet } = await waf().send(
        new GetIPSetCommand({ Name: key?.Name, Id: key?.Id, Scope: 'CLOUDFRONT' }),
      );
      return IPSet?.Addresses;
    };
    const save = (method: 'POST' | 'PUT', addresses: string[]) =>
      send<{ firewall: FirewallDto; keptIpSets: string[] }>(path, method, {
        source: 'NEW',
        ...(method === 'POST' ? NO_PROTECTIONS : {}),
        ipProtection: { action: 'BLOCK', addresses },
      });
    await save('POST', ['192.0.2.0/24']);
    const [firstSet] = await listAppIpSets();
    const webAclName = `lc-amp-shares-${appId}`;
    const { Summary: otherAcl } = await waf().send(
      new CreateWebACLCommand({
        Name: webAclName,
        Scope: 'CLOUDFRONT',
        DefaultAction: { Allow: {} },
        VisibilityConfig: FIREWALL_METRICS,
        Rules: [
          {
            Name: 'lc-amp-block',
            Priority: 0,
            Action: { Block: {} },
            Statement: { IPSetReferenceStatement: { ARN: firstSet?.ARN } },
            VisibilityConfig: FIREWALL_METRICS,
          },
        ],
      }),
    );

    // Act: edit the list, then turn it off and on again
    const edited = await save('PUT', ['198.51.100.0/24']);
    const setsAfterEdit = (await listAppIpSets()).map(({ Name }) => Name).sort();
    await send(path, 'DELETE');
    const setsAfterRemove = (await listAppIpSets()).map(({ Name }) => Name);
    const added = await save('POST', ['203.0.113.0/24']);
    const addressesOfOther = await readAddresses(firstSet);
    await send(path, 'DELETE');
    await deleteKeptWebAcl({ Name: webAclName, Id: otherAcl?.Id, Scope: 'CLOUDFRONT' });

    // Assert
    expect([edited.status, edited.body.keptIpSets]).toEqual([200, [firstSet?.Name]]);
    expect(edited.body.firewall.settings.ipProtection?.addresses).toEqual(['198.51.100.0/24']);
    expect(setsAfterEdit).toEqual([firstSet?.Name, `${firstSet?.Name}-2`]);
    expect(setsAfterRemove).toEqual([firstSet?.Name]);
    expect([added.status, added.body.keptIpSets]).toEqual([201, []]);
    expect(added.body.firewall.settings.ipProtection?.addresses).toEqual(['203.0.113.0/24']);
    expect(addressesOfOther).toEqual(['192.0.2.0/24']);
    expect(await listAppIpSets()).toEqual([]);
  });

  it('should remove the firewall and keep an IP set that another web ACL uses', async () => {
    // Arrange: the IPv4 set is used elsewhere, the IPv6 set is not
    const path = `/apps/${appId}/firewall`;
    await send(path, 'POST', {
      source: 'NEW',
      ...NO_PROTECTIONS,
      ipProtection: { action: 'BLOCK', addresses: ['192.0.2.0/24', '2001:db8::/32'] },
    });
    const ipv4Set = (await listAppIpSets()).find(({ Name }) => Name?.endsWith('-ipv4'));
    const webAclName = `lc-amp-uses-${appId}`;
    const { Summary: otherAcl } = await waf().send(
      new CreateWebACLCommand({
        Name: webAclName,
        Scope: 'CLOUDFRONT',
        DefaultAction: { Allow: {} },
        VisibilityConfig: FIREWALL_METRICS,
        Rules: [
          {
            Name: 'lc-amp-block',
            Priority: 0,
            Action: { Block: {} },
            Statement: { IPSetReferenceStatement: { ARN: ipv4Set?.ARN } },
            VisibilityConfig: FIREWALL_METRICS,
          },
        ],
      }),
    );

    // Act
    const removed = await send<{ keptIpSets: string[] }>(path, 'DELETE');
    const afterRemove = await send<{ firewall: FirewallDto }>(path);
    const ipSetNames = (await listAppIpSets()).map(({ Name }) => Name);
    await deleteKeptWebAcl({ Name: webAclName, Id: otherAcl?.Id, Scope: 'CLOUDFRONT' });

    // Assert
    expect([removed.status, removed.body]).toEqual([200, { keptIpSets: [ipv4Set?.Name] }]);
    expect(afterRemove.body.firewall).toMatchObject({ webAcl: null, keptWebAcl: null });
    expect(ipSetNames).toEqual([ipv4Set?.Name]);
  });

  it('should not take an IP protection with the IP set of somebody else for its own', async () => {
    // Arrange: somebody points Playground's rule to another IP set
    const { Summary: office } = await waf().send(
      new CreateIPSetCommand({
        Name: `lc-amp-office-${appId}`,
        Scope: 'CLOUDFRONT',
        IPAddressVersion: 'IPV4',
        Addresses: ['203.0.113.0/24'],
      }),
    );
    const officeRule: Rule = {
      Name: 'IpAddressProtection',
      Priority: 0,
      Action: { Block: {} },
      Statement: { IPSetReferenceStatement: { ARN: office?.ARN } },
      VisibilityConfig: FIREWALL_METRICS,
    };
    const firewall = await openFirewallWith({}, [officeRule]);

    // Act
    const opened = await firewall.read();
    await send(`/apps/${appId}/firewall`, 'DELETE');
    const afterRemove = await firewall.read();
    const rulesAfterRemove = await firewall.readRules();
    const added = await send<{ firewall: FirewallDto }>(`/apps/${appId}/firewall`, 'POST', {
      source: 'NEW',
      ...NO_PROTECTIONS,
      ...APP_IP_PROTECTION,
    });
    // With only its own rule left, the web ACL goes too
    await send(`/apps/${appId}/firewall`, 'DELETE');
    const officeKey = { Name: office?.Name, Id: office?.Id, Scope: 'CLOUDFRONT' as const };
    const { IPSet: officeSet, LockToken } = await waf().send(new GetIPSetCommand(officeKey));
    await waf().send(new DeleteIPSetCommand({ ...officeKey, LockToken }));

    // Assert: it stays with the web ACL, and only a protection that is turned on replaces it
    expect(opened.settings.ipProtection).toBeNull();
    expect(opened.rules).toEqual([
      expect.objectContaining({ protection: 'ipProtection', isChanged: true }),
    ]);
    expect(rulesAfterRemove).toEqual([officeRule]);
    expect(afterRemove.keptWebAcl).toEqual({
      name: `amplify-${appId}`,
      settings: opened.settings,
      rules: opened.rules,
      isUsedByOtherApps: false,
    });
    expect(added.body.firewall.settings).toEqual({ ...NO_PROTECTIONS, ...APP_IP_PROTECTION });
    expect(officeSet?.Addresses).toEqual(['203.0.113.0/24']);
  });

  it('should answer the Allow rules that WAF evaluates before a protection', async () => {
    // Arrange
    const allowGermany: Rule = {
      Name: 'lc-amp-allow-germany',
      Priority: 0,
      Action: { Allow: {} },
      Statement: { GeoMatchStatement: { CountryCodes: ['DE'] } },
      VisibilityConfig: FIREWALL_METRICS,
    };
    const firewall = await openFirewallWith({}, [allowGermany]);

    // Act
    const saved = await firewall.save({
      countryProtection: { action: 'BLOCK', countryCodes: ['DE'] },
    });
    const rules = await firewall.readRules();
    await firewall.cleanUp();

    // Assert: the order stays, so the page can warn that the first rule wins
    expect(saved.status).toBe(200);
    expect(rules[0]).toEqual(allowGermany);
    expect(saved.body.firewall.rules).toEqual([
      expect.objectContaining({
        name: 'lc-amp-allow-germany',
        priority: 0,
        action: 'Allow',
        protection: null,
      }),
      expect.objectContaining({
        name: 'CountryProtection',
        priority: 1,
        action: 'Block',
        protection: 'countryProtection',
        isChanged: false,
      }),
    ]);
  });

  it('should put its own rule in place of one that got another statement in WAF', async () => {
    // Arrange: somebody gave Playground's rule a second condition
    const firewall = await openFirewallWith({}, [
      {
        Name: 'CountryProtection',
        Priority: 0,
        Action: { Block: {} },
        Statement: {
          AndStatement: {
            Statements: [
              { GeoMatchStatement: { CountryCodes: ['DE'] } },
              { LabelMatchStatement: { Scope: 'LABEL', Key: 'lc-amp-test' } },
            ],
          },
        },
        VisibilityConfig: FIREWALL_METRICS,
      },
    ]);

    // Act
    const opened = await firewall.read();
    const saved = await firewall.save({
      countryProtection: { action: 'BLOCK', countryCodes: ['FR'] },
    });
    const rules = await firewall.readRules();
    await send(`/apps/${appId}/firewall`, 'DELETE');

    // Assert
    expect(opened.settings.countryProtection).toBeNull();
    expect(opened.rules[0]).toMatchObject({ protection: 'countryProtection', isChanged: true });
    expect(saved.status).toBe(200);
    expect(rules).toEqual([
      expect.objectContaining({
        Name: 'CountryProtection',
        Priority: 0,
        Statement: { GeoMatchStatement: { CountryCodes: ['FR'] } },
      }),
    ]);
  });

  it.each([
    { action: 'Block', name: 'lc-amp-foreign' },
    { action: 'Allow', name: 'lc-amp-foreign' },
    { action: 'Count', name: 'lc-amp-foreign' },
    { action: 'Allow', name: 'CountryProtection' },
    { action: 'Count', name: 'CountryProtection' },
  ] as const)(
    'should not take a rule $name with the action $action for the country protection',
    async ({ action, name }) => {
      // Arrange
      const isOwnRule = name === 'CountryProtection';
      await send(`/apps/${appId}/firewall`, 'POST', {
        source: 'NEW',
        amplifyRecommended: false,
        restrictDefaultDomain: true,
        ipProtection: null,
        countryProtection: null,
      });
      const { webAcl } = (await send<{ firewall: FirewallDto }>(`/apps/${appId}/firewall`)).body
        .firewall;
      const webAclKey = { Name: webAcl?.name, Id: webAcl?.id, Scope: 'CLOUDFRONT' as const };
      const readRules = async () =>
        (await waf().send(new GetWebACLCommand(webAclKey))).WebACL?.Rules ?? [];
      const before = await waf().send(new GetWebACLCommand(webAclKey));
      const elsewhere: Rule = {
        Name: name,
        Priority: 9,
        Action: { [action]: {} },
        Statement: { GeoMatchStatement: { CountryCodes: ['DE'] } },
        VisibilityConfig: before.WebACL?.VisibilityConfig,
      };
      await waf().send(
        new UpdateWebACLCommand({
          ...webAclKey,
          LockToken: before.LockToken,
          DefaultAction: before.WebACL?.DefaultAction,
          VisibilityConfig: before.WebACL?.VisibilityConfig,
          Rules: [...(before.WebACL?.Rules ?? []), elsewhere],
        }),
      );

      // Act
      const opened = await send<{ firewall: FirewallDto }>(`/apps/${appId}/firewall`);
      const loaded = loadedFrom(opened.body.firewall);
      const saved = await send<{ firewall: FirewallDto }>(`/apps/${appId}/firewall`, 'PUT', {
        source: 'NEW',
        countryProtection: { action: 'BLOCK', countryCodes: ['FR'] },
        loaded,
      });
      const outdated = await send(`/apps/${appId}/firewall`, 'PUT', {
        source: 'NEW',
        countryProtection: null,
        loaded,
      });
      const savedRules = await readRules();
      const switchedOff = await send(`/apps/${appId}/firewall`, 'PUT', {
        source: 'NEW',
        countryProtection: null,
        loaded: loadedFrom(saved.body.firewall),
      });
      const rulesAfterSwitchedOff = await readRules();
      await send(`/apps/${appId}/firewall`, 'DELETE');
      if (!isOwnRule) await deleteKeptWebAcl(webAclKey);

      // Assert
      expect(opened.body.firewall.settings.countryProtection).toBeNull();
      expect(opened.body.firewall.rules).toContainEqual(
        expect.objectContaining({
          name,
          action,
          protection: isOwnRule ? 'countryProtection' : null,
          isChanged: isOwnRule,
        }),
      );
      expect(saved.body.firewall.settings.countryProtection).toEqual({
        action: 'BLOCK',
        countryCodes: ['FR'],
      });
      expect([saved.status, outdated.status, switchedOff.status]).toEqual([200, 409, 200]);
      const countryRules = (rules: Rule[]) =>
        rules
          .filter((rule) => rule.Statement?.GeoMatchStatement)
          .map((rule) => [rule.Name, rule.Action, rule.Statement?.GeoMatchStatement?.CountryCodes]);
      const foreignRules = isOwnRule ? [] : [[name, { [action]: {} }, ['DE']]];
      expect(countryRules(savedRules)).toEqual([
        ...foreignRules,
        ['CountryProtection', { Block: {} }, ['FR']],
      ]);
      expect(countryRules(rulesAfterSwitchedOff)).toEqual(foreignRules);
    },
  );

  it('should keep a rule and settings added in WAF when the firewall is edited', async () => {
    // Arrange
    await send(`/apps/${appId}/firewall`, 'POST', {
      source: 'NEW',
      amplifyRecommended: false,
      restrictDefaultDomain: true,
      ipProtection: { action: 'BLOCK', addresses: ['192.0.2.0/24'] },
      countryProtection: null,
    });
    const opened = await send<{ firewall: FirewallDto }>(`/apps/${appId}/firewall`);
    const webAcl = opened.body.firewall.webAcl;
    const webAclKey = { Name: webAcl?.name, Id: webAcl?.id, Scope: 'CLOUDFRONT' as const };
    const before = await waf().send(new GetWebACLCommand(webAclKey));
    await waf().send(
      new UpdateWebACLCommand({
        ...webAclKey,
        LockToken: before.LockToken,
        DefaultAction: { Block: {} },
        VisibilityConfig: before.WebACL?.VisibilityConfig,
        TokenDomains: ['example.com'],
        Rules: [
          ...(before.WebACL?.Rules ?? []),
          {
            Name: 'lc-amp-rate',
            Priority: 9,
            Action: { Count: {} },
            Statement: { RateBasedStatement: { Limit: 500, AggregateKeyType: 'IP' } },
            VisibilityConfig: before.WebACL?.VisibilityConfig,
          },
        ],
      }),
    );
    const changed = await waf().send(new GetWebACLCommand(webAclKey));
    const loaded = loadedFrom(opened.body.firewall);

    // Act
    const edited = await send<{ firewall: FirewallDto }>(`/apps/${appId}/firewall`, 'PUT', {
      source: 'NEW',
      ipProtection: { action: 'ALLOW', addresses: ['198.51.100.0/24'] },
      loaded,
    });
    const outdated = await send(`/apps/${appId}/firewall`, 'PUT', {
      source: 'NEW',
      ipProtection: null,
      loaded,
    });
    const after = await waf().send(new GetWebACLCommand(webAclKey));
    const removed = await send(`/apps/${appId}/firewall`, 'DELETE');
    await deleteKeptWebAcl(webAclKey);

    // Assert
    expect(edited.status).toBe(200);
    expect(outdated.status).toBe(409);
    expect(edited.body.firewall.settings).toMatchObject({
      restrictDefaultDomain: true,
      ipProtection: { action: 'ALLOW', addresses: ['198.51.100.0/24'] },
    });
    const isIpRule = (rule: Rule) => rule.Name === 'IpAddressProtection';
    const withoutIpRule = (acl: WebACL | undefined) => ({
      ...acl,
      Rules: acl?.Rules?.filter((rule) => !isIpRule(rule)),
    });
    expect(withoutIpRule(after.WebACL)).toEqual({
      ...withoutIpRule(changed.WebACL),
      Capacity: after.WebACL?.Capacity,
    });
    expect(after.WebACL?.Rules?.map((rule) => rule.Priority)).toEqual(
      changed.WebACL?.Rules?.map((rule) => rule.Priority),
    );
    expect(removed.status).toBe(200);
  });

  it('should answer empty metric series for the app', async () => {
    const endTime = Date.now();
    const query = `startTime=${endTime - 3_600_000}&endTime=${endTime}&period=300`;

    const { status, body } = await send<{ metrics: { id: string; points: unknown[] }[] }>(
      `/apps/${appId}/metrics?${query}`,
    );

    expect(status).toBe(200);
    expect(body.metrics.map((series) => series.id)).toEqual([
      'requests',
      'bytesDownloaded',
      'bytesUploaded',
      'errors4xx',
      'errors5xx',
      'latency',
    ]);
  });

  it('should answer unsupported for access logs', async () => {
    const endTime = new Date();

    const { status, body } = await send(`/apps/${appId}/access-logs`, 'POST', {
      domainName: `${appId}.amplifyapp.com`,
      startTime: new Date(endTime.getTime() - 3_600_000).toISOString(),
      endTime: endTime.toISOString(),
    });

    expect(status).toBe(HTTP_NOT_IMPLEMENTED);
    expect(body.error?.code).toBe('UNSUPPORTED');
  });

  it('should save general settings and clear the service role', async () => {
    const roleArn = 'arn:aws:iam::000000000000:role/lc-amp-role';

    const saved = await send<{ app: AppDto }>(`/apps/${appId}`, 'PATCH', {
      description: 'lc-amp description',
      iamServiceRoleArn: roleArn,
    });
    const cleared = await send<{ app: AppDto }>(`/apps/${appId}`, 'PATCH', {
      iamServiceRoleArn: null,
    });
    const repository = await send(`/apps/${appId}`, 'PATCH', {
      repository: 'https://github.com/example/site',
    });

    expect(saved.body.app).toMatchObject({
      description: 'lc-amp description',
      iamServiceRoleArn: roleArn,
    });
    expect(cleared.body.app.iamServiceRoleArn).toBeNull();
    expect(repository.status).toBe(400);
  });

  it('should save branch settings and refuse a URL prefix another branch uses', async () => {
    const saved = await send<{ branch: BranchDto }>(branchPath(FEATURE_BRANCH), 'PATCH', {
      displayName: 'lc-amp-feature',
      enableSkewProtection: true,
      stage: 'BETA',
    });
    const taken = await send(branchPath(FEATURE_BRANCH), 'PATCH', { displayName: 'main' });

    expect(saved.body.branch).toMatchObject({
      branchName: FEATURE_BRANCH,
      displayName: 'lc-amp-feature',
      enableSkewProtection: true,
      stage: 'BETA',
    });
    expect(saved.body.branch.siteUrl).toContain('lc-amp-feature.');
    expect(taken.status).toBe(409);
  });
});
