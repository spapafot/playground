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

function blockRule(name: string, statement: Statement): Omit<Rule, 'Priority'> {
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

/** The web ACL rules for the form; ipSetArns are the IP sets holding the IP protection list. */
export function buildFirewallRules(settings: FirewallSettings, ipSetArns: string[]): Rule[] {
  const rules: Omit<Rule, 'Priority'>[] = [];
  if (settings.amplifyRecommended) {
    for (const groupName of AMPLIFY_RECOMMENDED_RULE_GROUPS) {
      const name = `${AWS_VENDOR}-${groupName}`;
      rules.push({
        Name: name,
        OverrideAction: { None: {} },
        Statement: { ManagedRuleGroupStatement: { VendorName: AWS_VENDOR, Name: groupName } },
        VisibilityConfig: visibility(name),
      });
    }
  }
  if (settings.restrictDefaultDomain) {
    rules.push(
      blockRule(RESTRICT_DEFAULT_DOMAIN_RULE, {
        ByteMatchStatement: {
          SearchString: new TextEncoder().encode(DEFAULT_DOMAIN_SUFFIX),
          FieldToMatch: { SingleHeader: { Name: HOST_HEADER } },
          TextTransformations: [{ Priority: 0, Type: 'LOWERCASE' }],
          PositionalConstraint: 'ENDS_WITH',
        },
      }),
    );
  }
  if (settings.ipProtection && ipSetArns.length > 0) {
    const references = ipSetArns.map((arn) => ({ IPSetReferenceStatement: { ARN: arn } }));
    const match: Statement =
      references.length === 1 && references[0]
        ? references[0]
        : { OrStatement: { Statements: references } };
    rules.push(blockRule(IP_PROTECTION_RULE, listStatement(settings.ipProtection.action, match)));
  }
  if (settings.countryProtection) {
    const match: Statement = {
      GeoMatchStatement: {
        CountryCodes: settings.countryProtection.countryCodes as CountryCode[],
      },
    };
    rules.push(
      blockRule(COUNTRY_PROTECTION_RULE, listStatement(settings.countryProtection.action, match)),
    );
  }
  return rules.map((rule, priority) => ({ ...rule, Priority: priority }));
}

function innerStatements(statement: Statement): Statement[] {
  const not = statement.NotStatement?.Statement;
  return [
    ...(not ? [not] : []),
    ...(statement.OrStatement?.Statements ?? []),
    ...(statement.AndStatement?.Statements ?? []),
  ];
}

/** Every statement in the tree, the given one first. */
function allStatements(statement: Statement | undefined): Statement[] {
  if (!statement) return [];
  return [statement, ...innerStatements(statement).flatMap(allStatements)];
}

function listActionOf(statement: Statement | undefined): FirewallListAction {
  return statement?.NotStatement ? 'ALLOW' : 'BLOCK';
}

function isDefaultDomainMatch(statement: Statement): boolean {
  const byteMatch = statement.ByteMatchStatement;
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
  const managedGroups = new Set(
    rules.flatMap((rule) =>
      allStatements(rule.Statement)
        .map((statement) => statement.ManagedRuleGroupStatement)
        .filter((group) => group?.VendorName === AWS_VENDOR)
        .map((group) => group?.Name ?? ''),
    ),
  );
  const ipRule = rules.find((rule) =>
    allStatements(rule.Statement).some((statement) => statement.IPSetReferenceStatement),
  );
  const countryRule = rules.find((rule) =>
    allStatements(rule.Statement).some((statement) => statement.GeoMatchStatement),
  );
  return {
    amplifyRecommended: AMPLIFY_RECOMMENDED_RULE_GROUPS.every((name) => managedGroups.has(name)),
    restrictDefaultDomain: rules.some((rule) =>
      allStatements(rule.Statement).some(isDefaultDomainMatch),
    ),
    ipProtection: ipRule
      ? {
          action: listActionOf(ipRule.Statement),
          ipSetArns: allStatements(ipRule.Statement).flatMap((statement) =>
            statement.IPSetReferenceStatement?.ARN ? [statement.IPSetReferenceStatement.ARN] : [],
          ),
        }
      : null,
    countryProtection: countryRule
      ? {
          action: listActionOf(countryRule.Statement),
          countryCodes: allStatements(countryRule.Statement).flatMap(
            (statement) => statement.GeoMatchStatement?.CountryCodes ?? [],
          ),
        }
      : null,
  };
}
