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

function isRecommendedRule(rule: Rule, groupName: string): boolean {
  const group = rule.Statement?.ManagedRuleGroupStatement;
  return group?.VendorName === AWS_VENDOR && group.Name === groupName;
}

function recommendedRule(groupName: string): NewRule {
  const name = `${AWS_VENDOR}-${groupName}`;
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

/** The statement inside a NotStatement, or the statement itself. */
function matchOf(rule: Rule): Statement | undefined {
  return rule.Statement?.NotStatement?.Statement ?? rule.Statement;
}

function ipSetArnsOf(rule: Rule): string[] {
  const match = matchOf(rule);
  const references = match?.OrStatement?.Statements ?? (match ? [match] : []);
  const arns = references.flatMap((statement) => statement.IPSetReferenceStatement?.ARN ?? []);
  // A rule with other conditions beside the IP sets is not the IP address protection
  return arns.length === references.length ? arns : [];
}

/** Whether a rule only counts the requests that it matches, which a test of a new rule does. */
export function isCountOnly(rule: Rule): boolean {
  return Boolean(rule.Action?.Count ?? rule.OverrideAction?.Count);
}

/** One switch of the form, with the name that Playground gives its rule. */
interface RuleKind {
  name: string;
  matches: (rule: Rule) => boolean;
}

const DEFAULT_DOMAIN_KIND: RuleKind = {
  name: RESTRICT_DEFAULT_DOMAIN_RULE,
  matches: isDefaultDomainRule,
};
const IP_KIND: RuleKind = {
  name: IP_PROTECTION_RULE,
  matches: (rule) => ipSetArnsOf(rule).length > 0,
};
const COUNTRY_KIND: RuleKind = {
  name: COUNTRY_PROTECTION_RULE,
  matches: (rule) => Boolean(matchOf(rule)?.GeoMatchStatement),
};

/**
 * The rule behind a switch that is on: the one Playground named, or else one that does the same.
 * A rule that counts or allows the matching requests protects nothing, so it is not the switch.
 */
function findRule(rules: Rule[], { name, matches }: RuleKind): Rule | undefined {
  const blocking = rules.filter((rule) => rule.Action?.Block && matches(rule));
  return blocking.find((rule) => rule.Name === name) ?? blocking[0];
}

/**
 * The rules of a web ACL after a change of the form's switches; `ipSetArns` are the IP sets that
 * hold the new IP protection list. A switch that is left out keeps its rule. Every rule that no
 * switch stands for stays as it is. Playground's own rule that somebody set to count or to allow
 * blocks again once its switch is turned on, because a web ACL takes each name only once.
 */
export function editFirewallRules(
  current: Rule[],
  changes: Partial<FirewallSettings>,
  ipSetArns: string[],
): Rule[] {
  let rules = current;
  let nextPriority = Math.max(-1, ...current.map((rule) => rule.Priority ?? 0)) + 1;

  function add(rule: NewRule): void {
    rules = [...rules, { ...rule, Priority: nextPriority }];
    nextPriority += 1;
  }

  /** Puts the statement of a switch into its rule, or takes the rule away for null. */
  function setRule(kind: RuleKind, statement: Statement | null): void {
    const existing = findRule(rules, kind);
    if (!statement) {
      rules = rules.filter((rule) => rule !== existing);
      return;
    }
    const edited = existing ?? rules.find((rule) => rule.Name === kind.name && kind.matches(rule));
    if (!edited) {
      add(blockRule(kind.name, statement));
      return;
    }
    // A blocking rule can have a response of its own
    const action = existing?.Action ?? { Block: {} };
    rules = rules.map((rule) =>
      rule === edited ? { ...rule, Action: action, Statement: statement } : rule,
    );
  }

  for (const groupName of AMPLIFY_RECOMMENDED_RULE_GROUPS) {
    if (changes.amplifyRecommended === false) {
      rules = rules.filter((rule) => !isRecommendedRule(rule, groupName));
    } else if (changes.amplifyRecommended) {
      const isInPlace = rules.some((rule) => isRecommendedRule(rule, groupName));
      if (!isInPlace) add(recommendedRule(groupName));
      rules = rules.map((rule) =>
        isRecommendedRule(rule, groupName) && isCountOnly(rule)
          ? { ...rule, OverrideAction: { None: {} } }
          : rule,
      );
    }
  }
  if (changes.restrictDefaultDomain === false) {
    setRule(DEFAULT_DOMAIN_KIND, null);
  } else if (changes.restrictDefaultDomain && !findRule(rules, DEFAULT_DOMAIN_KIND)) {
    setRule(DEFAULT_DOMAIN_KIND, DEFAULT_DOMAIN_STATEMENT);
  }
  if (changes.ipProtection !== undefined) {
    const statement = changes.ipProtection
      ? ipStatement(changes.ipProtection.action, ipSetArns)
      : null;
    setRule(IP_KIND, statement);
  }
  if (changes.countryProtection !== undefined) {
    const statement = changes.countryProtection
      ? countryStatement(changes.countryProtection)
      : null;
    setRule(COUNTRY_KIND, statement);
  }
  return rules;
}

const OWN_RULE_NAMES: ReadonlySet<string | undefined> = new Set([
  ...AMPLIFY_RECOMMENDED_RULE_GROUPS.map((groupName) => recommendedRule(groupName).Name),
  RESTRICT_DEFAULT_DOMAIN_RULE,
  IP_PROTECTION_RULE,
  COUNTRY_PROTECTION_RULE,
]);

/** Whether the rule has a name that Playground gives to the rule of a switch. */
export function isOwnRule(rule: Rule): boolean {
  return OWN_RULE_NAMES.has(rule.Name);
}

/** Whether somebody added rules to the web ACL that no switch of the form stands for. */
export function hasOtherRules(rules: Rule[]): boolean {
  return rules.some((rule) => !isOwnRule(rule));
}

function listActionOf(statement: Statement | undefined): FirewallListAction {
  return statement?.NotStatement ? 'ALLOW' : 'BLOCK';
}

function isDefaultDomainRule(rule: Rule): boolean {
  const byteMatch = rule.Statement?.ByteMatchStatement;
  if (!byteMatch?.SearchString) return false;
  const header = byteMatch.FieldToMatch?.SingleHeader?.Name ?? '';
  const searchString = new TextDecoder().decode(byteMatch.SearchString).toLowerCase();
  return header.toLowerCase() === HOST_HEADER && searchString.endsWith(DEFAULT_DOMAIN_SUFFIX);
}

/**
 * Reads the form's switches back from a web ACL's rules, by what the rules do rather than their
 * names, so a web ACL made elsewhere reads as far as it matches.
 */
export function parseFirewallRules(rules: Rule[]): ParsedFirewallRules {
  const ipRule = findRule(rules, IP_KIND);
  const countryRule = findRule(rules, COUNTRY_KIND);
  return {
    amplifyRecommended: AMPLIFY_RECOMMENDED_RULE_GROUPS.every((groupName) =>
      rules.some((rule) => isRecommendedRule(rule, groupName) && !isCountOnly(rule)),
    ),
    restrictDefaultDomain: findRule(rules, DEFAULT_DOMAIN_KIND) !== undefined,
    ipProtection: ipRule
      ? { action: listActionOf(ipRule.Statement), ipSetArns: ipSetArnsOf(ipRule) }
      : null,
    countryProtection: countryRule
      ? {
          action: listActionOf(countryRule.Statement),
          countryCodes: matchOf(countryRule)?.GeoMatchStatement?.CountryCodes ?? [],
        }
      : null,
  };
}
