import { request } from '../../../api/client';
import type { MetricTimeWindow } from '../../../components/metric-time-range';
import type { MetricSeries } from '../../../components/MetricChart';
import type { Ec2Tag } from '../shared/ec2-shared-types';
import { metricsQueryString } from '../shared/metrics-query-string';
import type {
  ClassicAttributes,
  ClassicHealthCheck,
  ClassicInstanceHealth,
  CertificateInput,
  ClassicListenerInput,
  ClassicLoadBalancerDetail,
  CreateClassicLoadBalancerInput,
  CreateLoadBalancerInput,
  InstanceOption,
  KeyValueAttribute,
  ListenerCertificate,
  ListenerChanges,
  ListenerInput,
  ListenerSummary,
  LoadBalancerIpAddressType,
  LoadBalancerResourceMap,
  LoadBalancerSummary,
  RuleChanges,
  RuleInput,
  RuleSummary,
  SecurityGroupChanges,
  SslPolicySummary,
  SubnetChanges,
  WebAclSummary,
} from './load-balancer-types';

const LOAD_BALANCERS_PATH = '/ec2/load-balancers';

function elbv2Path(name: string, suffix = ''): string {
  return `${LOAD_BALANCERS_PATH}/elbv2/${encodeURIComponent(name)}${suffix}`;
}

function classicPath(name: string, suffix = ''): string {
  return `${LOAD_BALANCERS_PATH}/classic/${encodeURIComponent(name)}${suffix}`;
}

function listenerPath(name: string, listenerId: string, suffix = ''): string {
  return elbv2Path(name, `/listeners/${encodeURIComponent(listenerId)}${suffix}`);
}

export const loadBalancersApi = {
  listLoadBalancers: async (): Promise<LoadBalancerSummary[]> =>
    (await request<{ loadBalancers: LoadBalancerSummary[] }>(LOAD_BALANCERS_PATH)).loadBalancers,

  createLoadBalancer: async (input: CreateLoadBalancerInput): Promise<LoadBalancerSummary> =>
    (
      await request<{ loadBalancer: LoadBalancerSummary }>(LOAD_BALANCERS_PATH, {
        method: 'POST',
        body: input,
      })
    ).loadBalancer,

  createClassicLoadBalancer: async (
    input: CreateClassicLoadBalancerInput,
  ): Promise<ClassicLoadBalancerDetail> =>
    (
      await request<{ loadBalancer: ClassicLoadBalancerDetail }>(`${LOAD_BALANCERS_PATH}/classic`, {
        method: 'POST',
        body: input,
      })
    ).loadBalancer,

  listInstances: async (): Promise<InstanceOption[]> =>
    (await request<{ instances: InstanceOption[] }>(`${LOAD_BALANCERS_PATH}/instances`)).instances,

  getLoadBalancer: async (name: string): Promise<LoadBalancerSummary> =>
    (await request<{ loadBalancer: LoadBalancerSummary }>(elbv2Path(name))).loadBalancer,

  deleteLoadBalancer: (name: string): Promise<void> =>
    request<void>(elbv2Path(name), { method: 'DELETE' }),

  listListeners: async (name: string): Promise<ListenerSummary[]> =>
    (await request<{ listeners: ListenerSummary[] }>(elbv2Path(name, '/listeners'))).listeners,

  addListener: (name: string, listener: ListenerInput): Promise<unknown> =>
    request<unknown>(elbv2Path(name, '/listeners'), { method: 'POST', body: listener }),

  updateListener: async (
    name: string,
    listenerId: string,
    changes: ListenerChanges,
  ): Promise<ListenerSummary> =>
    (
      await request<{ listener: ListenerSummary }>(listenerPath(name, listenerId), {
        method: 'PATCH',
        body: changes,
      })
    ).listener,

  listCertificates: async (name: string, listenerId: string): Promise<ListenerCertificate[]> =>
    (
      await request<{ certificates: ListenerCertificate[] }>(
        listenerPath(name, listenerId, '/certificates'),
      )
    ).certificates,

  addCertificate: (name: string, listenerId: string, certificate: CertificateInput) =>
    request<void>(listenerPath(name, listenerId, '/certificates'), {
      method: 'POST',
      body: certificate,
    }),

  removeCertificates: (name: string, listenerId: string, certificateArns: string[]) =>
    request<void>(listenerPath(name, listenerId, '/certificates/remove'), {
      method: 'POST',
      body: { certificateArns },
    }),

  listSslPolicies: async (type: 'application' | 'network'): Promise<SslPolicySummary[]> =>
    (
      await request<{ sslPolicies: SslPolicySummary[] }>(
        `${LOAD_BALANCERS_PATH}/ssl-policies?type=${type}`,
      )
    ).sslPolicies,

  /** The address a browser on this machine can open, or null. */
  getUrl: async (name: string): Promise<string | null> =>
    (await request<{ url: string | null }>(elbv2Path(name, '/url'))).url,

  deleteListener: (name: string, listenerId: string): Promise<void> =>
    request<void>(listenerPath(name, listenerId), { method: 'DELETE' }),

  listRules: async (name: string, listenerId: string): Promise<RuleSummary[]> =>
    (await request<{ rules: RuleSummary[] }>(listenerPath(name, listenerId, '/rules'))).rules,

  createRule: (name: string, listenerId: string, input: RuleInput): Promise<unknown> =>
    request<unknown>(listenerPath(name, listenerId, '/rules'), { method: 'POST', body: input }),

  updateRule: (
    name: string,
    listenerId: string,
    ruleId: string,
    changes: RuleChanges,
  ): Promise<void> =>
    request<void>(listenerPath(name, listenerId, `/rules/${encodeURIComponent(ruleId)}`), {
      method: 'PATCH',
      body: changes,
    }),

  setRulePriorities: (
    name: string,
    listenerId: string,
    priorities: Array<{ ruleId: string; priority: number }>,
  ): Promise<void> =>
    request<void>(listenerPath(name, listenerId, '/rule-priorities'), {
      method: 'PUT',
      body: { priorities },
    }),

  deleteRule: (name: string, listenerId: string, ruleId: string): Promise<void> =>
    request<void>(listenerPath(name, listenerId, `/rules/${encodeURIComponent(ruleId)}`), {
      method: 'DELETE',
    }),

  getAttributes: async (name: string): Promise<KeyValueAttribute[]> =>
    (await request<{ attributes: KeyValueAttribute[] }>(elbv2Path(name, '/attributes'))).attributes,

  setAttributes: (name: string, attributes: KeyValueAttribute[]): Promise<void> =>
    request<void>(elbv2Path(name, '/attributes'), { method: 'PUT', body: { attributes } }),

  changeSecurityGroups: (name: string, changes: SecurityGroupChanges): Promise<void> =>
    request<void>(elbv2Path(name, '/security-groups'), { method: 'PATCH', body: changes }),

  changeSubnets: (name: string, changes: SubnetChanges): Promise<void> =>
    request<void>(elbv2Path(name, '/subnets'), { method: 'PATCH', body: changes }),

  setIpAddressType: (name: string, ipAddressType: LoadBalancerIpAddressType): Promise<void> =>
    request<void>(elbv2Path(name, '/ip-address-type'), { method: 'PUT', body: { ipAddressType } }),

  listWebAcls: async (): Promise<WebAclSummary[]> =>
    (await request<{ webAcls: WebAclSummary[] }>(`${LOAD_BALANCERS_PATH}/web-acls`)).webAcls,

  getWebAcl: async (name: string): Promise<WebAclSummary | null> =>
    (await request<{ webAcl: WebAclSummary | null }>(elbv2Path(name, '/web-acl'))).webAcl,

  /** null takes the web ACL off. */
  setWebAcl: (name: string, webAclArn: string | null): Promise<void> =>
    request<void>(elbv2Path(name, '/web-acl'), { method: 'PUT', body: { webAclArn } }),

  getMetrics: async (name: string, window: MetricTimeWindow): Promise<MetricSeries[]> =>
    (
      await request<{ metrics: MetricSeries[] }>(
        elbv2Path(name, `/metrics?${metricsQueryString(window)}`),
      )
    ).metrics,

  getResourceMap: async (name: string): Promise<LoadBalancerResourceMap> =>
    (await request<{ resourceMap: LoadBalancerResourceMap }>(elbv2Path(name, '/resource-map')))
      .resourceMap,

  getTags: async (name: string): Promise<Ec2Tag[]> =>
    (await request<{ tags: Ec2Tag[] }>(elbv2Path(name, '/tags'))).tags,

  setTags: (name: string, tags: Ec2Tag[]): Promise<void> =>
    request<void>(elbv2Path(name, '/tags'), { method: 'PUT', body: { tags } }),

  getClassicLoadBalancer: async (name: string): Promise<ClassicLoadBalancerDetail> =>
    (await request<{ loadBalancer: ClassicLoadBalancerDetail }>(classicPath(name))).loadBalancer,

  deleteClassicLoadBalancer: (name: string): Promise<void> =>
    request<void>(classicPath(name), { method: 'DELETE' }),

  addClassicListener: (name: string, listener: ClassicListenerInput): Promise<void> =>
    request<void>(classicPath(name, '/listeners'), { method: 'POST', body: listener }),

  changeClassicCertificate: (
    name: string,
    port: number,
    certificate: CertificateInput,
  ): Promise<void> =>
    request<void>(classicPath(name, `/listeners/${port}/certificate`), {
      method: 'PUT',
      body: certificate,
    }),

  deleteClassicListener: (name: string, port: number): Promise<void> =>
    request<void>(classicPath(name, `/listeners/${port}`), { method: 'DELETE' }),

  changeClassicHealthCheck: (
    name: string,
    healthCheck: Partial<ClassicHealthCheck>,
  ): Promise<void> =>
    request<void>(classicPath(name, '/health-check'), { method: 'PATCH', body: { healthCheck } }),

  listClassicInstanceHealth: async (name: string): Promise<ClassicInstanceHealth[]> =>
    (await request<{ instances: ClassicInstanceHealth[] }>(classicPath(name, '/instance-health')))
      .instances,

  registerClassicInstances: (name: string, instanceIds: string[]): Promise<void> =>
    request<void>(classicPath(name, '/instances'), { method: 'POST', body: { instanceIds } }),

  deregisterClassicInstances: (name: string, instanceIds: string[]): Promise<void> =>
    request<void>(classicPath(name, '/instances/deregister'), {
      method: 'POST',
      body: { instanceIds },
    }),

  getClassicAttributes: async (name: string): Promise<ClassicAttributes> =>
    (await request<{ attributes: ClassicAttributes }>(classicPath(name, '/attributes'))).attributes,

  changeClassicAttributes: (name: string, changes: Partial<ClassicAttributes>): Promise<void> =>
    request<void>(classicPath(name, '/attributes'), { method: 'PATCH', body: changes }),

  changeClassicSecurityGroups: (name: string, changes: SecurityGroupChanges): Promise<void> =>
    request<void>(classicPath(name, '/security-groups'), { method: 'PATCH', body: changes }),

  changeClassicSubnets: (name: string, changes: SubnetChanges): Promise<void> =>
    request<void>(classicPath(name, '/subnets'), { method: 'PATCH', body: changes }),

  getClassicTags: async (name: string): Promise<Ec2Tag[]> =>
    (await request<{ tags: Ec2Tag[] }>(classicPath(name, '/tags'))).tags,
};
