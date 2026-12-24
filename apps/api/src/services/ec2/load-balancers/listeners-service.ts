import { connect } from 'node:net';
import {
  AddListenerCertificatesCommand,
  AddTagsCommand,
  CreateListenerCommand,
  CreateRuleCommand,
  DeleteListenerCommand,
  DeleteRuleCommand,
  DescribeSSLPoliciesCommand,
  DescribeTagsCommand,
  type ElasticLoadBalancingV2Client,
  type Listener,
  type LoadBalancer,
  type LoadBalancerTypeEnum,
  ModifyListenerCommand,
  ModifyRuleCommand,
  type MutualAuthenticationAttributes,
  RemoveListenerCertificatesCommand,
  RemoveTagsCommand,
  type Rule,
  SetRulePrioritiesCommand,
  paginateDescribeListenerCertificates,
  paginateDescribeListeners,
  paginateDescribeRules,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import type { Ec2Context } from '../ec2-context.js';
import { type Ec2Tag, toTags } from '../ec2-mappers.js';
import {
  assertOnlyRoutingAction,
  type ListenerAction,
  type ListenerActionInput,
  type RuleConditionInput,
  type RuleSummary,
  toListenerActions,
  toRuleSummary,
  toSdkActions,
  toSdkCondition,
} from './listener-actions.js';
import { type CertificateSource, withCertificate } from './listener-certificates.js';
import { SECURE_PROTOCOLS } from './listener-schemas.js';
import {
  arnId,
  assertPortIsFree,
  LoadBalancingRequestError,
  withPlainError,
} from './load-balancing-helpers.js';

// Without a policy the API falls back to ELBSecurityPolicy-2016-08, which still allows TLS 1.0
const DEFAULT_SSL_POLICY = 'ELBSecurityPolicy-TLS13-1-2-2021-06';
const NAME_TAG_KEY = 'Name';
/** The most resources one DescribeTags call takes. */
const MAX_ARNS_PER_TAGS_CALL = 20;
const CONNECT_TIMEOUT_MS = 1000;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

export interface MutualAuthentication {
  /** off, passthrough or verify */
  mode: string;
  trustStoreArn: string | null;
  ignoreClientCertificateExpiry: boolean;
  advertiseTrustStoreCaNames: boolean;
}

export interface ListenerSummary {
  /** The last segment of the ARN; the routes address listeners by it. */
  listenerId: string;
  arn: string;
  /** null for a Gateway Load Balancer's IP listener. */
  protocol: string | null;
  port: number | null;
  defaultActions: ListenerAction[];
  /** The next four are null or off for a listener without TLS. */
  sslPolicy: string | null;
  certificateArn: string | null;
  mutualAuthentication: MutualAuthentication | null;
  alpnPolicy: string | null;
}

export interface ListenerCertificate {
  certificateArn: string;
  isDefault: boolean;
}

export interface SslPolicySummary {
  name: string;
  protocols: string[];
}

export type MutualAuthenticationInput =
  | { mode: 'off' | 'passthrough' }
  | {
      mode: 'verify';
      trustStoreArn: string;
      ignoreClientCertificateExpiry: boolean;
      advertiseTrustStoreCaNames: boolean;
    };

export interface ListenerInput extends CertificateSource {
  /** Left out for a Gateway Load Balancer, whose listener takes every IP packet. */
  protocol?: string;
  port?: number;
  action: ListenerActionInput;
  sslPolicy?: string;
  mutualAuthentication?: MutualAuthenticationInput;
  alpnPolicy?: string;
}

/** Only what is present changes. A listener that becomes secure needs all its TLS settings. */
export type ListenerChanges = Partial<ListenerInput>;

export interface RuleInput {
  name?: string;
  priority: number;
  conditions: RuleConditionInput[];
  action: ListenerActionInput;
}

/** Only what is present changes; an empty name takes the Name tag away. */
export type RuleChanges = Partial<RuleInput>;

function toMutualAuthentication(
  attributes: MutualAuthenticationAttributes | undefined,
): MutualAuthentication | null {
  if (!attributes?.Mode) return null;
  return {
    mode: attributes.Mode,
    trustStoreArn: attributes.TrustStoreArn ?? null,
    ignoreClientCertificateExpiry: attributes.IgnoreClientCertificateExpiry ?? false,
    advertiseTrustStoreCaNames: attributes.AdvertiseTrustStoreCaNames === 'on',
  };
}

export function toListenerSummary(listener: Listener): ListenerSummary {
  const arn = listener.ListenerArn ?? '';
  return {
    listenerId: arnId(arn),
    arn,
    protocol: listener.Protocol ?? null,
    port: listener.Port ?? null,
    defaultActions: toListenerActions(listener.DefaultActions),
    sslPolicy: listener.SslPolicy ?? null,
    certificateArn: listener.Certificates?.[0]?.CertificateArn ?? null,
    mutualAuthentication: toMutualAuthentication(listener.MutualAuthentication),
    alpnPolicy: listener.AlpnPolicy?.[0] ?? null,
  };
}

function toSdkMutualAuthentication(
  input: MutualAuthenticationInput | undefined,
): MutualAuthenticationAttributes | undefined {
  if (!input) return undefined;
  if (input.mode !== 'verify') return { Mode: input.mode };
  return {
    Mode: input.mode,
    TrustStoreArn: input.trustStoreArn,
    IgnoreClientCertificateExpiry: input.ignoreClientCertificateExpiry,
    AdvertiseTrustStoreCaNames: input.advertiseTrustStoreCaNames ? 'on' : 'off',
  };
}

/** The part of a listener that CreateListener and ModifyListener share. */
function toSdkListener(input: ListenerInput, certificateArn: string | undefined) {
  const isSecure = SECURE_PROTOCOLS.includes(input.protocol ?? '');
  return {
    Protocol: input.protocol as Listener['Protocol'],
    Port: input.port,
    DefaultActions: toSdkActions(input.action),
    SslPolicy: isSecure ? (input.sslPolicy ?? DEFAULT_SSL_POLICY) : undefined,
    Certificates: isSecure ? [{ CertificateArn: certificateArn }] : undefined,
    MutualAuthentication:
      input.protocol === 'HTTPS'
        ? toSdkMutualAuthentication(input.mutualAuthentication)
        : undefined,
    AlpnPolicy: input.protocol === 'TLS' && input.alpnPolicy ? [input.alpnPolicy] : undefined,
  };
}

/** ModifyListener keeps what is left out, and drops the TLS settings of one that turns plain. */
function toSdkListenerChanges(changes: ListenerChanges, certificateArn: string | undefined) {
  const becomesSecure = SECURE_PROTOCOLS.includes(changes.protocol ?? '');
  return {
    Protocol: changes.protocol as Listener['Protocol'],
    Port: changes.port,
    DefaultActions: changes.action && toSdkActions(changes.action),
    SslPolicy: changes.sslPolicy ?? (becomesSecure ? DEFAULT_SSL_POLICY : undefined),
    Certificates: certificateArn ? [{ CertificateArn: certificateArn }] : undefined,
    MutualAuthentication: toSdkMutualAuthentication(changes.mutualAuthentication),
    AlpnPolicy: changes.alpnPolicy ? [changes.alpnPolicy] : undefined,
  };
}

function acceptsConnections(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ host, port, timeout: CONNECT_TIMEOUT_MS });
    const finish = (isOpen: boolean) => {
      socket.destroy();
      resolve(isOpen);
    };
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

const TARGET_GROUP_NAMES = /:targetgroup\/([^/]+)\//g;

/** A target group belongs to one load balancer; the emulator names the group by its ARN. */
function withPlainAssociationError<Result>(request: () => Promise<Result>): Promise<Result> {
  return withPlainError(
    'TargetGroupAssociationLimitException',
    (message) => {
      const names = [...message.matchAll(TARGET_GROUP_NAMES)].map(([, name]) => name);
      return `Another load balancer uses ${names.join(', ')}, and a target group can have only one. Choose another target group.`;
    },
    request,
  );
}

/** Refuses a priority that a rule has which is not among the changed ones. */
function assertPrioritiesAreFree(
  rules: readonly Rule[],
  changes: ReadonlyArray<{ ruleId: string; priority: number }>,
): void {
  const changedIds = new Set(changes.map(({ ruleId }) => ruleId));
  const taken = new Set(
    rules.filter((rule) => !changedIds.has(arnId(rule.RuleArn ?? ''))).map((rule) => rule.Priority),
  );
  const priority = changes.map((change) => String(change.priority)).find((it) => taken.has(it));
  if (priority !== undefined) {
    throw new LoadBalancingRequestError(
      'PriorityInUseException',
      `Another rule has the priority ${priority}.`,
    );
  }
}

/** Listeners, their certificates and their rules, for Application, Network and Gateway. */
export function createListenersService(
  clients: Pick<Ec2Context, 'elbv2' | 'acm' | 'apiHost'>,
  findLoadBalancer: (name: string) => Promise<LoadBalancer>,
) {
  const getClient: () => ElasticLoadBalancingV2Client = clients.elbv2;

  async function createListener(
    loadBalancerArn: string,
    type: string,
    input: ListenerInput,
  ): Promise<ListenerSummary> {
    return withCertificate(clients.acm(), input, async (certificateArn) => {
      const command = new CreateListenerCommand({
        LoadBalancerArn: loadBalancerArn,
        // A Gateway Load Balancer's listener has no protocol or port: it takes every IP packet
        ...(type === 'gateway'
          ? { DefaultActions: toSdkActions(input.action) }
          : toSdkListener(input, certificateArn)),
      });
      const response = await withPlainAssociationError(() => getClient().send(command));
      return toListenerSummary(response.Listeners?.[0] ?? {});
    });
  }

  async function describeListeners(name: string): Promise<Listener[]> {
    const { LoadBalancerArn } = await findLoadBalancer(name);
    const listeners: Listener[] = [];
    for await (const page of paginateDescribeListeners(
      { client: getClient() },
      { LoadBalancerArn },
    )) {
      listeners.push(...(page.Listeners ?? []));
    }
    return listeners;
  }

  async function listListeners(name: string): Promise<ListenerSummary[]> {
    return (await describeListeners(name))
      .map(toListenerSummary)
      .sort((left, right) => (left.port ?? 0) - (right.port ?? 0));
  }

  async function addListener(name: string, input: ListenerInput): Promise<ListenerSummary> {
    const loadBalancer = await findLoadBalancer(name);
    const existing = await describeListeners(name);
    if (loadBalancer.Type === 'gateway' && existing.length > 0) {
      throw new LoadBalancingRequestError(
        'DuplicateGatewayListener',
        'A Gateway Load Balancer can have only one listener, and this one has it already.',
      );
    }
    assertPortIsFree(
      input.port,
      existing.map((listener) => listener.Port),
    );
    return createListener(loadBalancer.LoadBalancerArn ?? '', loadBalancer.Type ?? '', input);
  }

  async function findListener(
    name: string,
    listenerId: string,
  ): Promise<Listener & { ListenerArn: string }> {
    const listener = (await describeListeners(name)).find(
      (candidate) => arnId(candidate.ListenerArn ?? '') === listenerId,
    );
    if (!listener?.ListenerArn) {
      throw new LoadBalancingRequestError('ListenerNotFound', `Listener '${listenerId}' not found`);
    }
    return { ...listener, ListenerArn: listener.ListenerArn };
  }

  async function findListenerArn(name: string, listenerId: string): Promise<string> {
    return (await findListener(name, listenerId)).ListenerArn;
  }

  async function updateListener(
    name: string,
    listenerId: string,
    changes: ListenerChanges,
  ): Promise<ListenerSummary> {
    const listener = await findListener(name, listenerId);
    if (changes.action) assertOnlyRoutingAction(listener.DefaultActions);
    if (changes.port !== undefined) {
      const others = (await describeListeners(name)).filter(
        (other) => other.ListenerArn !== listener.ListenerArn,
      );
      assertPortIsFree(
        changes.port,
        others.map((other) => other.Port),
      );
    }
    return withCertificate(clients.acm(), changes, async (certificateArn) => {
      const command = new ModifyListenerCommand({
        ListenerArn: listener.ListenerArn,
        ...toSdkListenerChanges(changes, certificateArn),
      });
      const response = await withPlainAssociationError(() => getClient().send(command));
      return toListenerSummary(response.Listeners?.[0] ?? {});
    });
  }

  async function deleteListener(name: string, listenerId: string): Promise<void> {
    await getClient().send(
      new DeleteListenerCommand({ ListenerArn: await findListenerArn(name, listenerId) }),
    );
  }

  async function listCertificates(
    name: string,
    listenerId: string,
  ): Promise<ListenerCertificate[]> {
    const certificates: ListenerCertificate[] = [];
    for await (const page of paginateDescribeListenerCertificates(
      { client: getClient() },
      { ListenerArn: await findListenerArn(name, listenerId) },
    )) {
      certificates.push(
        ...(page.Certificates ?? []).map((certificate) => ({
          certificateArn: certificate.CertificateArn ?? '',
          isDefault: certificate.IsDefault ?? false,
        })),
      );
    }
    // The default one first, as the console lists them
    return certificates.sort((left, right) => Number(right.isDefault) - Number(left.isDefault));
  }

  async function addCertificate(
    name: string,
    listenerId: string,
    source: CertificateSource,
  ): Promise<void> {
    const listenerArn = await findListenerArn(name, listenerId);
    // The emulator takes it a second time without an error, and lists the default one twice
    const listed = await listCertificates(name, listenerId);
    if (listed.some(({ certificateArn }) => certificateArn === source.certificateArn)) {
      throw new LoadBalancingRequestError(
        'DuplicateListenerCertificate',
        'The listener already has this certificate.',
      );
    }
    await withCertificate(clients.acm(), source, async (certificateArn) => {
      await getClient().send(
        new AddListenerCertificatesCommand({
          ListenerArn: listenerArn,
          Certificates: [{ CertificateArn: certificateArn }],
        }),
      );
    });
  }

  async function removeCertificates(
    name: string,
    listenerId: string,
    certificateArns: string[],
  ): Promise<void> {
    await getClient().send(
      new RemoveListenerCertificatesCommand({
        ListenerArn: await findListenerArn(name, listenerId),
        Certificates: certificateArns.map((CertificateArn) => ({ CertificateArn })),
      }),
    );
  }

  async function listSslPolicies(type: 'application' | 'network'): Promise<SslPolicySummary[]> {
    const policies: SslPolicySummary[] = [];
    let marker: string | undefined;
    do {
      const page = await getClient().send(
        new DescribeSSLPoliciesCommand({
          LoadBalancerType: type as LoadBalancerTypeEnum,
          Marker: marker,
        }),
      );
      policies.push(
        ...(page.SslPolicies ?? []).map((policy) => ({
          name: policy.Name ?? '',
          protocols: policy.SslProtocols ?? [],
        })),
      );
      marker = page.NextMarker;
    } while (marker);
    return policies;
  }

  /**
   * The address a browser can open, or null. The emulator serves every listener of a load
   * balancer on one port of this machine: a plain HTTP request reaches the HTTP listener with
   * the lowest port, a TLS one the HTTPS listener. Inside a container (an API that listens on
   * more than loopback) the port answers here, but may not be published to the user's machine.
   */
  async function getUrl(name: string): Promise<string | null> {
    const loadBalancer = await findLoadBalancer(name);
    const [host = '', port = ''] = loadBalancer.DNSName?.split(':') ?? [];
    if (loadBalancer.Type !== 'application' || !port || !LOOPBACK_HOSTS.has(clients.apiHost)) {
      return null;
    }
    const protocols = (await describeListeners(name)).map((listener) => listener.Protocol);
    const scheme = ['HTTP', 'HTTPS'].find((protocol) =>
      protocols.some((used) => used === protocol),
    );
    if (!scheme || !(await acceptsConnections(host, Number(port)))) return null;
    return `${scheme.toLowerCase()}://${host}:${port}`;
  }

  async function describeRules(name: string, listenerId: string): Promise<Rule[]> {
    const rules: Rule[] = [];
    for await (const page of paginateDescribeRules(
      { client: getClient() },
      { ListenerArn: await findListenerArn(name, listenerId) },
    )) {
      rules.push(...(page.Rules ?? []));
    }
    return rules;
  }

  async function describeRuleTags(rules: readonly Rule[]): Promise<Map<string, Ec2Tag[]>> {
    // The emulator answers RuleNotFound for the tags of a default rule
    const arns = rules.flatMap((rule) => (rule.RuleArn && !rule.IsDefault ? [rule.RuleArn] : []));
    const tags = new Map<string, Ec2Tag[]>();
    for (let start = 0; start < arns.length; start += MAX_ARNS_PER_TAGS_CALL) {
      const response = await getClient().send(
        new DescribeTagsCommand({
          ResourceArns: arns.slice(start, start + MAX_ARNS_PER_TAGS_CALL),
        }),
      );
      for (const description of response.TagDescriptions ?? []) {
        tags.set(description.ResourceArn ?? '', toTags(description.Tags));
      }
    }
    return tags;
  }

  async function listRules(name: string, listenerId: string): Promise<RuleSummary[]> {
    const rules = await describeRules(name, listenerId);
    const tags = await describeRuleTags(rules);
    // Numbered rules in priority order, the default rule last, as the console lists them
    return rules
      .map((rule) => toRuleSummary(rule, tags.get(rule.RuleArn ?? '')))
      .sort((left, right) => {
        if (left.isDefault !== right.isDefault) return left.isDefault ? 1 : -1;
        return Number(left.priority) - Number(right.priority);
      });
  }

  async function createRule(
    name: string,
    listenerId: string,
    input: RuleInput,
  ): Promise<RuleSummary> {
    const tags = input.name ? [{ key: NAME_TAG_KEY, value: input.name }] : [];
    const response = await getClient().send(
      new CreateRuleCommand({
        ListenerArn: await findListenerArn(name, listenerId),
        Priority: input.priority,
        Conditions: input.conditions.map(toSdkCondition),
        Actions: toSdkActions(input.action),
        Tags: tags.length > 0 ? tags.map((tag) => ({ Key: tag.key, Value: tag.value })) : undefined,
      }),
    );
    return toRuleSummary(response.Rules?.[0] ?? {}, tags);
  }

  function findRule(rules: readonly Rule[], ruleId: string): Rule & { RuleArn: string } {
    const rule = rules.find((candidate) => arnId(candidate.RuleArn ?? '') === ruleId);
    if (!rule?.RuleArn) {
      throw new LoadBalancingRequestError('RuleNotFound', `Rule '${ruleId}' not found`);
    }
    return { ...rule, RuleArn: rule.RuleArn };
  }

  async function setRuleName(ruleArn: string, name: string): Promise<void> {
    const ResourceArns = [ruleArn];
    if (name === '') {
      await getClient().send(new RemoveTagsCommand({ ResourceArns, TagKeys: [NAME_TAG_KEY] }));
      return;
    }
    await getClient().send(
      new AddTagsCommand({ ResourceArns, Tags: [{ Key: NAME_TAG_KEY, Value: name }] }),
    );
  }

  async function updateRule(
    name: string,
    listenerId: string,
    ruleId: string,
    changes: RuleChanges,
  ): Promise<void> {
    const rules = await describeRules(name, listenerId);
    const rule = findRule(rules, ruleId);
    const { priority } = changes;
    if (changes.action) assertOnlyRoutingAction(rule.Actions);
    // The priority has its own call: check it first, so a taken one leaves the rule unchanged
    if (priority !== undefined) assertPrioritiesAreFree(rules, [{ ruleId, priority }]);
    if (changes.conditions || changes.action) {
      await getClient().send(
        new ModifyRuleCommand({
          RuleArn: rule.RuleArn,
          Conditions: changes.conditions?.map(toSdkCondition),
          Actions: changes.action && toSdkActions(changes.action),
        }),
      );
    }
    if (priority !== undefined && rule.Priority !== String(priority)) {
      await getClient().send(
        new SetRulePrioritiesCommand({
          RulePriorities: [{ RuleArn: rule.RuleArn, Priority: priority }],
        }),
      );
    }
    if (changes.name !== undefined) await setRuleName(rule.RuleArn, changes.name);
  }

  async function setRulePriorities(
    name: string,
    listenerId: string,
    priorities: ReadonlyArray<{ ruleId: string; priority: number }>,
  ): Promise<void> {
    const rules = await describeRules(name, listenerId);
    assertPrioritiesAreFree(rules, priorities);
    await getClient().send(
      new SetRulePrioritiesCommand({
        RulePriorities: priorities.map(({ ruleId, priority }) => ({
          RuleArn: findRule(rules, ruleId).RuleArn,
          Priority: priority,
        })),
      }),
    );
  }

  async function deleteRule(name: string, listenerId: string, ruleId: string): Promise<void> {
    const rule = findRule(await describeRules(name, listenerId), ruleId);
    await getClient().send(new DeleteRuleCommand({ RuleArn: rule.RuleArn }));
  }

  return {
    createListener,
    listListeners,
    addListener,
    updateListener,
    deleteListener,
    listCertificates,
    addCertificate,
    removeCertificates,
    listSslPolicies,
    getUrl,
    listRules,
    createRule,
    updateRule,
    setRulePriorities,
    deleteRule,
  };
}
