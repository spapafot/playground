import { randomUUID } from 'node:crypto';
import type { CloudFrontClient } from '@aws-sdk/client-cloudfront';
import {
  CreateWebACLCommand,
  DeleteWebACLCommand,
  GetWebACLCommand,
  ListWebACLsCommand,
  type Rule,
  type Scope,
  type Statement,
  type VisibilityConfig,
  type WAFV2Client,
} from '@aws-sdk/client-wafv2';
import { type OnFailure, withReportedRollback } from '../../shared/reported-rollback.js';
import { isNonexistentItem, listAllPages } from '../../waf/waf-common.js';
import { nameFromWebAclArn, readWebAclArn, saveWebAclArn } from './web-acl-store.js';

/** "counting" is the monitor mode of the console: the rules match, but block nothing. */
export type ProtectionState = 'off' | 'counting' | 'on';

export interface ProtectionsDto {
  /** Null without a web ACL. */
  webAcl: { arn: string; name: string } | null;
  /** Null when WAF doesn't have the web ACL, or when there is none. */
  states: {
    core: ProtectionState;
    ddos: ProtectionState;
    rateLimiting: ProtectionState;
    sql: ProtectionState;
  } | null;
  ruleCount: number;
}

export interface WebAclOptionDto {
  arn: string;
  name: string;
  description: string | null;
}

export type WebAclChoice =
  | { kind: 'none' }
  | { kind: 'existing'; arn: string }
  /** A new web ACL with the rule groups that the console recommends. */
  | { kind: 'recommended'; isMonitoring: boolean };

const SCOPE: Scope = 'CLOUDFRONT';
const WEB_ACL_ARN = /^arn:[^:]+:wafv2:[^:]*:\d*:global\/webacl\/(?<name>[^/]+)\/(?<id>[^/]+)$/;
const NAME_PREFIX = 'CreatedByCloudFront';
const RANDOM_LENGTH = 8;

const KNOWN_BAD_INPUTS = 'AWSManagedRulesKnownBadInputsRuleSet';
/** The three that the console names under "Included security protections". */
const CORE_GROUPS = [
  'AWSManagedRulesAmazonIpReputationList',
  'AWSManagedRulesCommonRuleSet',
  KNOWN_BAD_INPUTS,
];
const DDOS_GROUPS = ['AWSManagedRulesAntiDDoSRuleSet'];
const SQL_GROUPS = ['AWSManagedRulesSQLiRuleSet'];
/** Matches each request to 127.0.0.1, where the distributions of the emulator answer. */
const LOCAL_HOST_RULE = 'Host_localhost_HEADER';

function visibilityOf(metricName: string): VisibilityConfig {
  return { SampledRequestsEnabled: true, CloudWatchMetricsEnabled: true, MetricName: metricName };
}

function toRecommendedRule(group: string, priority: number, isMonitoring: boolean): Rule {
  const name = `AWS-${group}`;
  return {
    Name: name,
    Priority: priority,
    OverrideAction: isMonitoring ? { Count: {} } : { None: {} },
    Statement: {
      ManagedRuleGroupStatement: {
        VendorName: 'AWS',
        Name: group,
        ...(group === KNOWN_BAD_INPUTS && {
          RuleActionOverrides: [{ Name: LOCAL_HOST_RULE, ActionToUse: { Count: {} } }],
        }),
      },
    },
    VisibilityConfig: visibilityOf(name),
  };
}

function nestedStatements({ AndStatement, OrStatement, NotStatement }: Statement): Statement[] {
  return [
    ...(AndStatement?.Statements ?? []),
    ...(OrStatement?.Statements ?? []),
    ...(NotStatement?.Statement ? [NotStatement.Statement] : []),
  ];
}

function looksForSql(statement: Statement | undefined): boolean {
  if (!statement) return false;
  return Boolean(statement.SqliMatchStatement) || nestedStatements(statement).some(looksForSql);
}

function isOneOf(groups: readonly string[], { Statement: statement }: Rule): boolean {
  return groups.includes(statement?.ManagedRuleGroupStatement?.Name ?? '');
}

/** Whether the rules that belong to a protection act, only count, or aren't there. */
function stateOf(rules: readonly Rule[], belongs: (rule: Rule) => boolean): ProtectionState {
  const own = rules.filter((rule) => belongs(rule) && !rule.Action?.Allow);
  if (own.length === 0) return 'off';
  const isCounting = ({ Action, OverrideAction }: Rule) =>
    Boolean(Action?.Count ?? OverrideAction?.Count);
  return own.every(isCounting) ? 'counting' : 'on';
}

export function createProtectionsService(
  getClient: () => CloudFrontClient,
  getWaf: () => WAFV2Client,
) {
  async function listWebAcls(): Promise<WebAclOptionDto[]> {
    const summaries = await listAllPages(async (page) => {
      const answer = await getWaf().send(new ListWebACLsCommand({ Scope: SCOPE, ...page }));
      return { items: answer.WebACLs, nextMarker: answer.NextMarker };
    });
    return summaries.map(({ ARN: arn = '', Name: name = '', Description: description }) => ({
      arn,
      name,
      description: description || null,
    }));
  }

  /** Null for a web ACL that WAF doesn't have, and for a text that is no ARN of WAF. */
  async function readRules(webAclArn: string): Promise<Rule[] | null> {
    const { name, id } = WEB_ACL_ARN.exec(webAclArn)?.groups ?? {};
    if (!name || !id) return null;
    try {
      const { WebACL: webAcl } = await getWaf().send(
        new GetWebACLCommand({ Name: name, Id: id, Scope: SCOPE }),
      );
      return webAcl?.Rules ?? [];
    } catch (error) {
      if (isNonexistentItem(error)) return null;
      throw error;
    }
  }

  async function getProtections(distributionId: string): Promise<ProtectionsDto> {
    const arn = await readWebAclArn(getClient(), distributionId);
    if (!arn) return { webAcl: null, states: null, ruleCount: 0 };
    const rules = await readRules(arn);
    return {
      webAcl: { arn, name: nameFromWebAclArn(arn) },
      states: rules && {
        core: stateOf(rules, (rule) => isOneOf(CORE_GROUPS, rule)),
        ddos: stateOf(rules, (rule) => isOneOf(DDOS_GROUPS, rule)),
        rateLimiting: stateOf(rules, (rule) => Boolean(rule.Statement?.RateBasedStatement)),
        sql: stateOf(rules, (rule) => isOneOf(SQL_GROUPS, rule) || looksForSql(rule.Statement)),
      },
      ruleCount: rules?.length ?? 0,
    };
  }

  /** The ARN of the web ACL to use, after making it for "recommended". Null for none. */
  async function resolveWebAcl(choice: WebAclChoice, onFailure: OnFailure): Promise<string | null> {
    if (choice.kind === 'none') return null;
    if (choice.kind === 'existing') return choice.arn;
    const name = `${NAME_PREFIX}-${randomUUID().slice(0, RANDOM_LENGTH)}`;
    const { Summary: created } = await getWaf().send(
      new CreateWebACLCommand({
        Name: name,
        Scope: SCOPE,
        DefaultAction: { Allow: {} },
        Rules: CORE_GROUPS.map((group, index) =>
          toRecommendedRule(group, index, choice.isMonitoring),
        ),
        VisibilityConfig: visibilityOf(name),
      }),
    );
    if (!created?.ARN) throw new Error('AWS WAF answered without the ARN of the new web ACL.');
    onFailure(
      () =>
        getWaf().send(
          new DeleteWebACLCommand({
            Name: created.Name,
            Id: created.Id,
            Scope: SCOPE,
            LockToken: created.LockToken,
          }),
        ),
      `The web ACL ${name} was created and is still there.`,
    );
    return created.ARN;
  }

  async function updateWebAcl(
    distributionId: string,
    { choice, loaded }: { choice: WebAclChoice; loaded: string | null },
  ): Promise<void> {
    await withReportedRollback('Delete it by hand.', async (onFailure) => {
      const webAclArn = await resolveWebAcl(choice, onFailure);
      await saveWebAclArn(getClient, distributionId, webAclArn, loaded);
    });
  }

  return { listWebAcls, getProtections, resolveWebAcl, updateWebAcl };
}

export type ProtectionsService = ReturnType<typeof createProtectionsService>;
