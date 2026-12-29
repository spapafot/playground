import { request } from '../../api/client';
import { wafKeyText } from './waf-paths';
import type { MetricTimeWindow } from '../../components/metric-time-range';
import type {
  CreateIpSetInput,
  CreateRegexPatternSetInput,
  CreateRuleGroupInput,
  CreateWebAclInput,
  FirehoseDestination,
  IpSet,
  IpSetContent,
  LoggingEdit,
  LoggingState,
  ManagedRuleGroup,
  ManagedRuleGroupDetail,
  NewRule,
  OrderEdit,
  ProtectedResource,
  RegexPatternSet,
  RegexPatternSetContent,
  ResourceCandidate,
  ResourceChoice,
  ResponseBodyEdit,
  RuleEdit,
  RuleGroupDetail,
  RuleGroupRow,
  RuleGroupSettings,
  RuleHolderKind,
  RuleJson,
  SampledRequest,
  Scope,
  SettingsEdit,
  Traffic,
  WafKey,
  WafResource,
  WebAclDetail,
  WebAclRow,
} from './waf-types';

function pathOf(collection: string, key: WafKey, rest = ''): string {
  const segments = wafKeyText(key).split('/').map(encodeURIComponent);
  return `/waf/${collection}/${segments.join('/')}${rest}`;
}

export const wafApi = {
  listWebAcls: async (): Promise<WebAclRow[]> =>
    (await request<{ webAcls: WebAclRow[] }>('/waf/web-acls')).webAcls,
  getWebAcl: async (key: WafKey): Promise<WebAclDetail> =>
    (await request<{ webAcl: WebAclDetail }>(pathOf('web-acls', key))).webAcl,
  createWebAcl: async (body: CreateWebAclInput): Promise<WafResource> =>
    (await request<{ webAcl: WafResource }>('/waf/web-acls', { method: 'POST', body })).webAcl,
  changeWebAclSettings: (key: WafKey, body: SettingsEdit): Promise<void> =>
    request(pathOf('web-acls', key), { method: 'PATCH', body }),
  deleteWebAcl: (key: WafKey): Promise<void> =>
    request(pathOf('web-acls', key), { method: 'DELETE' }),

  listProtectedResources: async (key: WafKey): Promise<ProtectedResource[]> =>
    (await request<{ resources: ProtectedResource[] }>(pathOf('web-acls', key, '/resources')))
      .resources,
  associateResources: (key: WafKey, resources: ResourceChoice[]): Promise<void> =>
    request(pathOf('web-acls', key, '/resources'), { method: 'POST', body: { resources } }),
  disassociateResource: (key: WafKey, arn: string): Promise<void> =>
    request(pathOf('web-acls', key, `/resources?arn=${encodeURIComponent(arn)}`), {
      method: 'DELETE',
    }),
  listResourceCandidates: async (scope: Scope): Promise<ResourceCandidate[]> =>
    (await request<{ resources: ResourceCandidate[] }>(`/waf/resources?scope=${scope}`)).resources,

  getLogging: (key: WafKey): Promise<LoggingState> => request(pathOf('web-acls', key, '/logging')),
  saveLogging: (key: WafKey, body: LoggingEdit): Promise<void> =>
    request(pathOf('web-acls', key, '/logging'), { method: 'PUT', body }),
  disableLogging: (key: WafKey): Promise<void> =>
    request(pathOf('web-acls', key, '/logging'), { method: 'DELETE' }),
  listFirehoseDestinations: async (): Promise<FirehoseDestination[]> =>
    (await request<{ firehoseDestinations: FirehoseDestination[] }>('/waf/firehose-destinations'))
      .firehoseDestinations,
  getTraffic: async (key: WafKey, window: MetricTimeWindow): Promise<Traffic> => {
    const query = new URLSearchParams({
      startTime: String(window.startTime.getTime()),
      endTime: String(window.endTime.getTime()),
      period: String(window.period),
    });
    const path = pathOf('web-acls', key, `/metrics?${query}`);
    return (await request<{ traffic: Traffic }>(path)).traffic;
  },
  listSampledRequests: async (key: WafKey): Promise<SampledRequest[]> =>
    (
      await request<{ sampledRequests: SampledRequest[] }>(
        pathOf('web-acls', key, '/sampled-requests'),
      )
    ).sampledRequests,

  addRule: (kind: RuleHolderKind, key: WafKey, body: NewRule): Promise<void> =>
    request(pathOf(kind, key, '/rules'), { method: 'POST', body }),
  replaceRule: (kind: RuleHolderKind, key: WafKey, body: RuleEdit): Promise<void> =>
    request(pathOf(kind, key, '/rules'), { method: 'PUT', body }),
  deleteRule: (kind: RuleHolderKind, key: WafKey, name: string): Promise<void> =>
    request(pathOf(kind, key, `/rules/${encodeURIComponent(name)}`), { method: 'DELETE' }),
  reorderRules: (kind: RuleHolderKind, key: WafKey, body: OrderEdit): Promise<void> =>
    request(pathOf(kind, key, '/rule-order'), { method: 'PUT', body }),
  listRuleCapacities: async (
    kind: RuleHolderKind,
    key: WafKey,
  ): Promise<Record<string, number | null>> =>
    (
      await request<{ capacities: Record<string, number | null> }>(
        pathOf(kind, key, '/rule-capacities'),
      )
    ).capacities,
  putResponseBody: (
    kind: RuleHolderKind,
    key: WafKey,
    { name, ...body }: ResponseBodyEdit,
  ): Promise<void> =>
    request(pathOf(kind, key, `/response-bodies/${encodeURIComponent(name)}`), {
      method: 'PUT',
      body,
    }),
  deleteResponseBody: (kind: RuleHolderKind, key: WafKey, name: string): Promise<void> =>
    request(pathOf(kind, key, `/response-bodies/${encodeURIComponent(name)}`), {
      method: 'DELETE',
    }),
  checkCapacity: async (scope: Scope, rules: RuleJson[]): Promise<number> =>
    (
      await request<{ capacity: number }>('/waf/capacity', {
        method: 'POST',
        body: { scope, rules },
      })
    ).capacity,

  listManagedRuleGroups: async (scope: Scope): Promise<ManagedRuleGroup[]> =>
    (
      await request<{ managedRuleGroups: ManagedRuleGroup[] }>(
        `/waf/managed-rule-groups?scope=${scope}`,
      )
    ).managedRuleGroups,
  getManagedRuleGroup: async (
    scope: Scope,
    { vendorName, name, version }: { vendorName: string; name: string; version?: string },
  ): Promise<ManagedRuleGroupDetail> => {
    const path = [vendorName, name].map(encodeURIComponent).join('/');
    const query = new URLSearchParams({ scope, ...(version && { version }) });
    const body = await request<{ managedRuleGroup: ManagedRuleGroupDetail }>(
      `/waf/managed-rule-groups/${path}?${query}`,
    );
    return body.managedRuleGroup;
  },

  listIpSets: async (): Promise<WafResource[]> =>
    (await request<{ ipSets: WafResource[] }>('/waf/ip-sets')).ipSets,
  getIpSet: async (key: WafKey): Promise<IpSet> =>
    (await request<{ ipSet: IpSet }>(pathOf('ip-sets', key))).ipSet,
  createIpSet: async (body: CreateIpSetInput): Promise<WafResource> =>
    (await request<{ ipSet: WafResource }>('/waf/ip-sets', { method: 'POST', body })).ipSet,
  updateIpSet: (key: WafKey, body: IpSetContent & { loaded: IpSetContent }): Promise<void> =>
    request(pathOf('ip-sets', key), { method: 'PATCH', body }),
  deleteIpSet: (key: WafKey): Promise<void> =>
    request(pathOf('ip-sets', key), { method: 'DELETE' }),

  listRegexPatternSets: async (): Promise<WafResource[]> =>
    (await request<{ regexPatternSets: WafResource[] }>('/waf/regex-pattern-sets'))
      .regexPatternSets,
  getRegexPatternSet: async (key: WafKey): Promise<RegexPatternSet> =>
    (await request<{ regexPatternSet: RegexPatternSet }>(pathOf('regex-pattern-sets', key)))
      .regexPatternSet,
  createRegexPatternSet: async (body: CreateRegexPatternSetInput): Promise<WafResource> =>
    (
      await request<{ regexPatternSet: WafResource }>('/waf/regex-pattern-sets', {
        method: 'POST',
        body,
      })
    ).regexPatternSet,
  updateRegexPatternSet: (
    key: WafKey,
    body: RegexPatternSetContent & { loaded: RegexPatternSetContent },
  ): Promise<void> => request(pathOf('regex-pattern-sets', key), { method: 'PATCH', body }),
  deleteRegexPatternSet: (key: WafKey): Promise<void> =>
    request(pathOf('regex-pattern-sets', key), { method: 'DELETE' }),

  listRuleGroups: async (): Promise<RuleGroupRow[]> =>
    (await request<{ ruleGroups: RuleGroupRow[] }>('/waf/rule-groups')).ruleGroups,
  getRuleGroup: async (key: WafKey): Promise<RuleGroupDetail> =>
    (await request<{ ruleGroup: RuleGroupDetail }>(pathOf('rule-groups', key))).ruleGroup,
  createRuleGroup: async (body: CreateRuleGroupInput): Promise<WafResource> =>
    (await request<{ ruleGroup: WafResource }>('/waf/rule-groups', { method: 'POST', body }))
      .ruleGroup,
  changeRuleGroupSettings: (
    key: WafKey,
    body: RuleGroupSettings & { loaded: RuleGroupSettings },
  ): Promise<void> => request(pathOf('rule-groups', key), { method: 'PATCH', body }),
  deleteRuleGroup: (key: WafKey): Promise<void> =>
    request(pathOf('rule-groups', key), { method: 'DELETE' }),
};
