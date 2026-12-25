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

/** The rule behind one switch: the one Playground named, or else one that does the same. */
function findRule(rules: Rule[], name: string, matches: (rule: Rule) => boolean): Rule | undefined {
  return rules.find((rule) => rule.Name === name && matches(rule)) ?? rules.find(matches);
}

const findDefaultDomainRule = (rules: Rule[]) =>
  findRule(rules, RESTRICT_DEFAULT_DOMAIN_RULE, isDefaultDomainRule);
const findIpRule = (rules: Rule[]) =>
  findRule(rules, IP_PROTECTION_RULE, (rule) => ipSetArnsOf(rule).length > 0);
const findCountryRule = (rules: Rule[]) =>
  findRule(rules, COUNTRY_PROTECTION_RULE, (rule) => Boolean(matchOf(rule)?.GeoMatchStatement));

/**
 * The rules of a web ACL after a change of the form's switches; `ipSetArns` are the IP sets that
 * hold the new IP protection list. A switch that is left out keeps its rule. Every rule that no
 * switch stands for stays as it is, and an edited rule keeps its action, such as Count.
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
  function setRule(existing: Rule | undefined, name: string, statement: Statement | null): void {
    if (statement && !existing) {
      add(blockRule(name, statement));
      return;
    }
    rules = rules.flatMap((rule) => {
      if (rule !== existing) return [rule];
      return statement ? [{ ...rule, Statement: statement }] : [];
    });
  }

  for (const groupName of AMPLIFY_RECOMMENDED_RULE_GROUPS) {
    if (changes.amplifyRecommended === false) {
      rules = rules.filter((rule) => !isRecommendedRule(rule, groupName));
    } else if (
      changes.amplifyRecommended &&
      !rules.some((rule) => isRecommendedRule(rule, groupName))
    ) {
      add(recommendedRule(groupName));
    }
  }
  if (changes.restrictDefaultDomain !== undefined) {
    const existing = findDefaultDomainRule(rules);
    const statement = changes.restrictDefaultDomain ? DEFAULT_DOMAIN_STATEMENT : null;
    if (!existing || !statement) setRule(existing, RESTRICT_DEFAULT_DOMAIN_RULE, statement);
  }
  if (changes.ipProtection !== undefined) {
    const statement = changes.ipProtection
      ? ipStatement(changes.ipProtection.action, ipSetArns)
      : null;
    setRule(findIpRule(rules), IP_PROTECTION_RULE, statement);
  }
  if (changes.countryProtection !== undefined) {
    const statement = changes.countryProtection
      ? countryStatement(changes.countryProtection)
      : null;
    setRule(findCountryRule(rules), COUNTRY_PROTECTION_RULE, statement);
  }
  return rules;
}

/** Whether somebody added rules to the web ACL that no switch of the form stands for. */
export function hasOtherRules(rules: Rule[]): boolean {
  const ownNames = new Set<string | undefined>([
    ...AMPLIFY_RECOMMENDED_RULE_GROUPS.map((groupName) => recommendedRule(groupName).Name),
    RESTRICT_DEFAULT_DOMAIN_RULE,
    IP_PROTECTION_RULE,
    COUNTRY_PROTECTION_RULE,
  ]);
  return rules.some((rule) => !ownNames.has(rule.Name));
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
  const ipRule = findIpRule(rules);
  const countryRule = findCountryRule(rules);
  return {
    amplifyRecommended: AMPLIFY_RECOMMENDED_RULE_GROUPS.every((groupName) =>
      rules.some((rule) => isRecommendedRule(rule, groupName)),
    ),
    restrictDefaultDomain: findDefaultDomainRule(rules) !== undefined,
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
