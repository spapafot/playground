import { createHash } from 'node:crypto';
import { isIPv4 } from 'node:net';
import type { CountryCode, Rule, Statement } from '@aws-sdk/client-wafv2';

/**
 * "Enable Amplify-recommended Firewall protection": the three AWS managed rule groups behind the
 * console's three bullets (common vulnerabilities, known bad inputs, Amazon IP reputation).
 */
export const AMPLIFY_RECOMMENDED_RULE_GROUPS = [
  'AWSManagedRulesAmazonIpReputationList',
  'AWSManagedRulesCommonRuleSet',
  'AWSManagedRulesKnownBadInputsRuleSet',
] as const;

export type FirewallSwitch = keyof FirewallSettings;

/** Whether an IP set is one that Playground made for the IP protection. */
export type IsOwnIpSet = (ipSetArn: string) => boolean;

const AWS_VENDOR = 'AWS';
const DEFAULT_DOMAIN_SUFFIX = 'amplifyapp.com';
const HOST_HEADER = 'host';
const RESTRICT_DEFAULT_DOMAIN_RULE = 'RestrictAmplifyAppDomain';
const IP_PROTECTION_RULE = 'IpAddressProtection';
const COUNTRY_PROTECTION_RULE = 'CountryProtection';

/**
 * "Allow": anything not on the list is blocked. "Block": only the list is blocked. Both are a
 * rule with the Block action, the "Allow" one around a NotStatement.
 */
export type FirewallListAction = 'ALLOW' | 'BLOCK';

export interface IpProtection {
  action: FirewallListAction;
  /** IPv4 and IPv6 CIDRs, such as 192.0.2.0/24. */
  addresses: string[];
}

export interface CountryProtection {
  action: FirewallListAction;
  /** ISO 3166 alpha-2 codes, such as US. */
  countryCodes: string[];
}

/** The switches of Add firewall. */
export interface FirewallSettings {
  amplifyRecommended: boolean;
  /** "Restrict access to amplifyapp.com": blocks requests to the app's default domain. */
  restrictDefaultDomain: boolean;
  ipProtection: IpProtection | null;
  countryProtection: CountryProtection | null;
}

/** What a web ACL's rules say, with the IP set ARNs still to be read. */
export interface ParsedFirewallRules {
  amplifyRecommended: boolean;
  restrictDefaultDomain: boolean;
  ipProtection: { action: FirewallListAction; ipSetArns: string[] } | null;
  countryProtection: CountryProtection | null;
}

export interface SplitAddresses {
  ipv4: string[];
  ipv6: string[];
}

function visibility(metricName: string) {
  return { SampledRequestsEnabled: true, CloudWatchMetricsEnabled: true, MetricName: metricName };
}

function listStatement(action: FirewallListAction, match: Statement): Statement {
  return action === 'ALLOW' ? { NotStatement: { Statement: match } } : match;
}

type NewRule = Omit<Rule, 'Priority'>;

function blockRule(name: string, statement: Statement): NewRule {
  return {
    Name: name,
    Action: { Block: {} },
    Statement: statement,
    VisibilityConfig: visibility(name),
  };
}

export function splitAddresses(addresses: string[]): SplitAddresses {
  const ipv4 = addresses.filter((address) => isIPv4(address.split('/')[0] ?? ''));
  return { ipv4, ipv6: addresses.filter((address) => !ipv4.includes(address)) };
}

function recommendedRuleName(groupName: string): string {
  return `${AWS_VENDOR}-${groupName}`;
}

function recommendedRule(groupName: string): NewRule {
  const name = recommendedRuleName(groupName);
  return {
    Name: name,
    OverrideAction: { None: {} },
    Statement: { ManagedRuleGroupStatement: { VendorName: AWS_VENDOR, Name: groupName } },
    VisibilityConfig: visibility(name),
  };
}

const DEFAULT_DOMAIN_STATEMENT: Statement = {
  ByteMatchStatement: {
    SearchString: new TextEncoder().encode(DEFAULT_DOMAIN_SUFFIX),
    FieldToMatch: { SingleHeader: { Name: HOST_HEADER } },
    TextTransformations: [{ Priority: 0, Type: 'LOWERCASE' }],
    PositionalConstraint: 'ENDS_WITH',
  },
};

function ipStatement(action: FirewallListAction, ipSetArns: string[]): Statement {
  const references = ipSetArns.map((arn) => ({ IPSetReferenceStatement: { ARN: arn } }));
  return listStatement(
    action,
    references.length === 1 && references[0]
      ? references[0]
      : { OrStatement: { Statements: references } },
  );
}

function countryStatement({ action, countryCodes }: CountryProtection): Statement {
  return listStatement(action, {
    GeoMatchStatement: { CountryCodes: countryCodes as CountryCode[] },
  });
}

const OWN_RULE_NAMES: Readonly<Record<FirewallSwitch, readonly string[]>> = {
  amplifyRecommended: AMPLIFY_RECOMMENDED_RULE_GROUPS.map(recommendedRuleName),
  restrictDefaultDomain: [RESTRICT_DEFAULT_DOMAIN_RULE],
  ipProtection: [IP_PROTECTION_RULE],
  countryProtection: [COUNTRY_PROTECTION_RULE],
};

export const FIREWALL_SWITCHES = Object.keys(OWN_RULE_NAMES) as FirewallSwitch[];

/** The switch whose rule has this name in a web ACL that Playground writes. */
export function switchOfRule(rule: Rule): FirewallSwitch | null {
  return FIREWALL_SWITCHES.find((name) => OWN_RULE_NAMES[name].includes(rule.Name ?? '')) ?? null;
}

/** The statement inside a NotStatement, or the statement itself. */
function matchOf(rule: Rule): Statement | undefined {
  return rule.Statement?.NotStatement?.Statement ?? rule.Statement;
}

function listActionOf(rule: Rule): FirewallListAction {
  return rule.Statement?.NotStatement ? 'ALLOW' : 'BLOCK';
}

function ipSetArnsOf(rule: Rule): string[] {
  const match = matchOf(rule);
  const references = match?.OrStatement?.Statements ?? (match ? [match] : []);
  return references.flatMap((statement) => statement.IPSetReferenceStatement?.ARN ?? []);
}

function countryCodesOf(rule: Rule): string[] {
  return matchOf(rule)?.GeoMatchStatement?.CountryCodes ?? [];
}

/** The rule that Playground writes under this name for the IP sets or countries of the rule. */
function asPlaygroundWrites(rule: Rule): NewRule | null {
  switch (rule.Name) {
    case RESTRICT_DEFAULT_DOMAIN_RULE:
      return blockRule(RESTRICT_DEFAULT_DOMAIN_RULE, DEFAULT_DOMAIN_STATEMENT);
    case IP_PROTECTION_RULE:
      return blockRule(IP_PROTECTION_RULE, ipStatement(listActionOf(rule), ipSetArnsOf(rule)));
    case COUNTRY_PROTECTION_RULE:
      return blockRule(
        COUNTRY_PROTECTION_RULE,
        countryStatement({ action: listActionOf(rule), countryCodes: countryCodesOf(rule) }),
      );
    default: {
      const groupName = AMPLIFY_RECOMMENDED_RULE_GROUPS.find(
        (candidate) => recommendedRuleName(candidate) === rule.Name,
      );
      return groupName ? recommendedRule(groupName) : null;
    }
  }
}

/** The content of a rule part as text, equal for parts that differ only in their layout. */
function contentText(part: unknown): string {
  return JSON.stringify(part, (_key, value: unknown) => {
    if (value instanceof Uint8Array) return new TextDecoder().decode(value);
    if (Array.isArray(value)) {
      return value.every((entry) => typeof entry === 'string') ? [...value].sort() : value;
    }
    if (typeof value !== 'object' || value === null) return value;
    const fields = Object.entries(value).filter(
      ([, field]) => !(Array.isArray(field) && field.length === 0),
    );
    return Object.fromEntries(fields.sort(([left], [right]) => (left < right ? -1 : 1)));
  });
}

/**
 * Whether the rule is the one that Playground made for a switch: its name, its statement and its
 * action. Only such a rule stands for the switch. A rule that somebody else added never does, also
 * when it blocks the same requests, and neither does one that somebody changed in AWS WAF, such as
 * an IP protection that points to another IP set. A Block with a response of its own still blocks.
 */
export function isPlaygroundRule(rule: Rule, isOwnIpSet: IsOwnIpSet): boolean {
  const written = asPlaygroundWrites(rule);
  if (!written) return false;
  if (rule.Name === IP_PROTECTION_RULE && !ipSetArnsOf(rule).every(isOwnIpSet)) return false;
  const isActionKept = written.Action
    ? Boolean(rule.Action?.Block)
    : Boolean(rule.OverrideAction?.None);
  return isActionKept && contentText(rule.Statement) === contentText(written.Statement);
}

/** Tells whether the statement or the action of a rule changed between two reads. */
export function ruleFingerprint({ Action, OverrideAction, Statement }: Rule): string {
  return createHash('sha256')
    .update(contentText({ Action, OverrideAction, Statement }))
    .digest('hex');
}

/** The fingerprints of a switch's rules, null for a rule that is not there. */
export function switchFingerprints(
  name: FirewallSwitch,
  fingerprints: Readonly<Record<string, string>>,
): (string | null)[] {
  return OWN_RULE_NAMES[name].map((ruleName) => fingerprints[ruleName] ?? null);
}

/** Whether a rule only counts the requests that it matches, which a test of a new rule does. */
export function isCountOnly(rule: Rule): boolean {
  return Boolean(rule.Action?.Count ?? rule.OverrideAction?.Count);
}

/**
 * The rules of a web ACL after a change of the form's switches; `ipSetArns` are the IP sets that
 * hold the new IP protection list. A switch that is left out keeps its rule. Turning a switch on
 * writes Playground's rule: in place of one with its name that somebody changed, because a web ACL
 * takes each name only once, and otherwise after all others. Turning it off takes only Playground's
 * own rule away. Every other rule stays as it is, in its place.
 */
export function editFirewallRules(
  current: Rule[],
  changes: Partial<FirewallSettings>,
  ipSetArns: string[],
  isOwnIpSet: IsOwnIpSet,
): Rule[] {
  let rules = current;

  function put(rule: NewRule): void {
    const stored = rules.find((candidate) => candidate.Name === rule.Name);
    if (!stored) {
      const lastPriority = Math.max(-1, ...rules.map(({ Priority }) => Priority ?? 0));
      rules = [...rules, { ...rule, Priority: lastPriority + 1 }];
      return;
    }
    const edited = isPlaygroundRule(stored, isOwnIpSet)
      ? { ...stored, Statement: rule.Statement }
      : { ...rule, Priority: stored.Priority };
    rules = rules.map((candidate) => (candidate === stored ? edited : candidate));
  }

  function edit(name: FirewallSwitch, newRules: readonly NewRule[] | null): void {
    if (newRules) newRules.forEach(put);
    else {
      rules = rules.filter(
        (rule) => switchOfRule(rule) !== name || !isPlaygroundRule(rule, isOwnIpSet),
      );
    }
  }

  const { amplifyRecommended, restrictDefaultDomain, ipProtection, countryProtection } = changes;
  if (amplifyRecommended !== undefined) {
    edit(
      'amplifyRecommended',
      amplifyRecommended ? AMPLIFY_RECOMMENDED_RULE_GROUPS.map(recommendedRule) : null,
    );
  }
  if (restrictDefaultDomain !== undefined) {
    const rule = blockRule(RESTRICT_DEFAULT_DOMAIN_RULE, DEFAULT_DOMAIN_STATEMENT);
    edit('restrictDefaultDomain', restrictDefaultDomain ? [rule] : null);
  }
  if (ipProtection !== undefined) {
    edit(
      'ipProtection',
      ipProtection && [blockRule(IP_PROTECTION_RULE, ipStatement(ipProtection.action, ipSetArns))],
    );
  }
  if (countryProtection !== undefined) {
    edit(
      'countryProtection',
      countryProtection && [
        blockRule(COUNTRY_PROTECTION_RULE, countryStatement(countryProtection)),
      ],
    );
  }
  return rules;
}

/** Reads the form's switches back from a web ACL, each from the rule that Playground made. */
export function parseFirewallRules(rules: Rule[], isOwnIpSet: IsOwnIpSet): ParsedFirewallRules {
  const own = new Map(
    rules.filter((rule) => isPlaygroundRule(rule, isOwnIpSet)).map((rule) => [rule.Name, rule]),
  );
  const ipRule = own.get(IP_PROTECTION_RULE);
  const countryRule = own.get(COUNTRY_PROTECTION_RULE);
  return {
    amplifyRecommended: OWN_RULE_NAMES.amplifyRecommended.every((name) => own.has(name)),
    restrictDefaultDomain: own.has(RESTRICT_DEFAULT_DOMAIN_RULE),
    ipProtection: ipRule ? { action: listActionOf(ipRule), ipSetArns: ipSetArnsOf(ipRule) } : null,
    countryProtection: countryRule
      ? { action: listActionOf(countryRule), countryCodes: countryCodesOf(countryRule) }
      : null,
  };
}
