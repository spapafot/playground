import type { Scope, WafKey } from './waf-types';

export const WAF_BASE_PATH = '/waf';

const SEGMENT_OF_SCOPE: Readonly<Record<Scope, string>> = {
  REGIONAL: 'regional',
  CLOUDFRONT: 'global',
};

/** "regional/<name>/<id>", as the ARN of the resource ends. Names and IDs have no slashes. */
export function wafKeyText({ scope, name, id }: WafKey): string {
  return `${SEGMENT_OF_SCOPE[scope]}/${name}/${id}`;
}

function scopeOfSegment(segment: string | undefined): Scope | null {
  if (segment === SEGMENT_OF_SCOPE.REGIONAL) return 'REGIONAL';
  return segment === SEGMENT_OF_SCOPE.CLOUDFRONT ? 'CLOUDFRONT' : null;
}

/** Null for a text that names no resource. */
export function parseWafKey(text: string | null): WafKey | null {
  const [segment, name, id, ...rest] = text?.split('/') ?? [];
  const scope = scopeOfSegment(segment);
  return scope && name && id && rest.length === 0 ? { scope, name, id } : null;
}

const ARN_RESOURCE_SEGMENT = 5;

/** The scope, name and ID at the end of an ARN: "<scope>/<type>/<name>/<id>". Null for others. */
export function wafKeyFromArn(arn: string): WafKey | null {
  const [segment, , name, id] = arn.split(':')[ARN_RESOURCE_SEGMENT]?.split('/') ?? [];
  return parseWafKey(`${segment}/${name ?? ''}/${id ?? ''}`);
}

/** The key in the path of a page about one resource. */
export function wafKeyFromParams(params: Readonly<Record<string, string | undefined>>): WafKey {
  const { scope, name = '', id = '' } = params;
  return { scope: scopeOfSegment(scope) ?? 'REGIONAL', name, id };
}

export const WAF_KEY_PATTERN = ':scope/:name/:id';

/** The panels of a web ACL on the list page. The start panel has no name in the address. */
export type WebAclPanelId =
  'details' | 'resources' | 'response-bodies' | 'response-body' | RulePanelId;

/** The panels of a rule group. */
export type RuleGroupPanelId = 'details' | 'response-bodies' | 'response-body' | RulePanelId;

/** The panels about rules, which web ACLs and rule groups share. */
export type RulePanelId =
  | 'rules'
  | 'rule'
  | 'add-rule'
  | 'add-custom-rule'
  | 'add-ip-rule'
  | 'add-geo-rule'
  | 'add-rate-rule'
  | 'build-rule'
  | 'add-managed-group'
  | 'managed-group'
  | 'add-own-group';

export interface PanelAddress {
  /** The web ACL or rule group. */
  key: WafKey;
  /** Undefined for the start panel. */
  panel?: string;
  /** What the panel is about, such as the name of a rule. */
  item?: string;
}

const WEB_ACL_PARAM = 'webAcl';
const RULE_GROUP_PARAM = 'ruleGroup';
type PanelResourceParam = typeof WEB_ACL_PARAM | typeof RULE_GROUP_PARAM;

function toPanelQuery(param: PanelResourceParam, address: PanelAddress): URLSearchParams {
  const { key, panel, item } = address;
  return new URLSearchParams({
    [param]: wafKeyText(key),
    ...(panel && { panel }),
    ...(item && { item }),
  });
}

/** Null when no panel is open. */
function readPanelQuery(param: PanelResourceParam, query: URLSearchParams): PanelAddress | null {
  const key = parseWafKey(query.get(param));
  if (!key) return null;
  return { key, panel: query.get('panel') ?? undefined, item: query.get('item') ?? undefined };
}

const CREATE_PANEL = 'create';

/** How the open panel of a page stands in the query of the page. */
export interface PanelAddressing {
  /** Null when no panel is open. */
  read: (query: URLSearchParams) => PanelAddress | null;
  toQuery: (address: PanelAddress) => URLSearchParams;
  /** Whether the panel for a new resource is open, which has no key yet. */
  isCreating: (query: URLSearchParams) => boolean;
}

function panelsOfList(param: PanelResourceParam): PanelAddressing {
  return {
    read: (query) => readPanelQuery(param, query),
    toQuery: (address) => toPanelQuery(param, address),
    isCreating: (query) => !query.has(param) && query.get('panel') === CREATE_PANEL,
  };
}

export const WEB_ACL_PANELS = panelsOfList(WEB_ACL_PARAM);
export const RULE_GROUP_PANELS = panelsOfList(RULE_GROUP_PARAM);

/** The panels of a page about one resource, whose path has the key. */
export function panelsOfPage(key: WafKey, panels: readonly string[]): PanelAddressing {
  return {
    read: (query) => {
      const panel = query.get('panel');
      return panel && panels.includes(panel) ? { key, panel } : null;
    },
    toQuery: ({ panel }) => new URLSearchParams(panel && { panel }),
    isCreating: () => false,
  };
}

export const SAMPLED_REQUESTS_PARAM = 'sampledRequests';

const WEB_ACLS = `${WAF_BASE_PATH}/web-acls`;
const RULE_GROUPS = `${WAF_BASE_PATH}/rule-groups`;
const IP_SETS = `${WAF_BASE_PATH}/ip-sets`;
const REGEX_PATTERN_SETS = `${WAF_BASE_PATH}/regex-pattern-sets`;

export const wafPaths = {
  webAcls: WEB_ACLS,
  createWebAcl: `${WEB_ACLS}/create`,
  /** The list with a panel of the web ACL open. */
  webAcl: (key: WafKey, panel?: WebAclPanelId, item?: string) =>
    `${WEB_ACLS}?${toPanelQuery(WEB_ACL_PARAM, { key, panel, item })}`,
  dashboard: (key: WafKey) => `${WEB_ACLS}/${wafKeyText(key)}/dashboard`,
  /** The dashboard with its panel of sampled requests open. */
  sampledRequests: (key: WafKey) =>
    `${WEB_ACLS}/${wafKeyText(key)}/dashboard?${SAMPLED_REQUESTS_PARAM}=open`,
  logging: (key: WafKey) => `${WEB_ACLS}/${wafKeyText(key)}/logging`,
  ruleGroups: RULE_GROUPS,
  createRuleGroup: `${RULE_GROUPS}?panel=${CREATE_PANEL}`,
  ruleGroup: (key: WafKey, panel?: RuleGroupPanelId, item?: string) =>
    `${RULE_GROUPS}?${toPanelQuery(RULE_GROUP_PARAM, { key, panel, item })}`,
  ipSets: IP_SETS,
  createIpSet: `${IP_SETS}/create`,
  ipSet: (key: WafKey) => `${IP_SETS}/${wafKeyText(key)}`,
  editIpSet: (key: WafKey) => `${IP_SETS}/${wafKeyText(key)}/edit`,
  regexPatternSets: REGEX_PATTERN_SETS,
  createRegexPatternSet: `${REGEX_PATTERN_SETS}/create`,
  regexPatternSet: (key: WafKey) => `${REGEX_PATTERN_SETS}/${wafKeyText(key)}`,
  editRegexPatternSet: (key: WafKey) => `${REGEX_PATTERN_SETS}/${wafKeyText(key)}/edit`,
};
