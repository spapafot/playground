import {
  CreateWebACLCommand,
  type DefaultAction,
  DeleteWebACLCommand,
  ListLoggingConfigurationsCommand,
  ListTagsForResourceCommand,
  type Scope,
  type WebACL,
  type WebACLSummary,
} from '@aws-sdk/client-wafv2';
import { readEach } from '../../shared/read-each.js';
import { withReportedRollback } from '../../shared/reported-rollback.js';
import { associateResources, type ResourceChoice } from '../resources/resources-service.js';
import { fromWafJson, type RuleJson, toWafJson, type WafJson } from '../rule-json.js';
import { addRules } from '../rules/rule-changes.js';
import {
  forBothScopes,
  isNonexistentItem,
  isStaleLockToken,
  listAllPages,
  toDescriptionInput,
  toKeyInput,
  type WafKey,
} from '../waf-common.js';
import type { WafContext } from '../waf-context.js';
import { listWebAclOptions, listWebAclSummaries, type WebAclOptionDto } from './list-web-acls.js';
import { changeSettings, type SettingsEdit } from './web-acl-settings.js';
import { readWebAcl, saveWebAcl } from './web-acl-store.js';

export interface WebAclDto {
  id: string;
  name: string;
  arn: string;
  /** "CLOUDFRONT" for distributions and Amplify apps, "REGIONAL" for everything else. */
  scope: Scope;
  description: string | null;
}

export interface WebAclRowDto extends WebAclDto {
  ruleCount: number;
  isLoggingEnabled: boolean;
}

export interface WebAclDetailDto extends WebAclDto {
  tags: Record<string, string>;
  /** The whole web ACL as WAF stores it: its rules, settings and capacity. */
  document: WafJson;
}

export interface CreateWebAclInput {
  name: string;
  scope: Scope;
  description: string | null;
  defaultAction: WafJson;
  cloudWatchMetrics: boolean;
  sampledRequests: boolean;
  metricName: string;
  rules: RuleJson[];
  resources: ResourceChoice[];
}

const TAG_LIST_LIMIT = 100;
/** Somebody can save in the moment between the read and the delete. */
const MAX_DELETE_ATTEMPTS = 3;

export function toWebAcl(webAcl: WebACLSummary | WebACL, scope: Scope): WebAclDto {
  return {
    id: webAcl.Id ?? '',
    name: webAcl.Name ?? '',
    arn: webAcl.ARN ?? '',
    scope,
    description: webAcl.Description || null,
  };
}

export function createWebAclService(context: WafContext) {
  const { waf } = context;

  const listSummaries = () =>
    forBothScopes(async (scope) =>
      (await listWebAclSummaries(waf(), scope)).map((webAcl) => toWebAcl(webAcl, scope)),
    );

  async function listArnsWithLogging(): Promise<Set<string>> {
    const configurations = await forBothScopes((scope) =>
      listAllPages(async (page) => {
        const answer = await waf().send(
          new ListLoggingConfigurationsCommand({ Scope: scope, ...page }),
        );
        return { items: answer.LoggingConfigurations, nextMarker: answer.NextMarker };
      }),
    );
    return new Set(configurations.map(({ ResourceArn: arn }) => arn ?? ''));
  }

  async function listTags(arn: string): Promise<Record<string, string>> {
    const { TagInfoForResource: info } = await waf().send(
      new ListTagsForResourceCommand({ ResourceARN: arn, Limit: TAG_LIST_LIMIT }),
    );
    return Object.fromEntries((info?.TagList ?? []).map((tag) => [tag.Key ?? '', tag.Value ?? '']));
  }

  return {
    async listWebAcls(): Promise<WebAclRowDto[]> {
      const [summaries, arnsWithLogging] = await Promise.all([
        listSummaries(),
        listArnsWithLogging(),
      ]);
      const rows = await readEach(summaries, async (summary): Promise<WebAclRowDto[]> => {
        try {
          const { state } = await readWebAcl(waf, summary);
          const isLoggingEnabled = arnsWithLogging.has(summary.arn);
          return [{ ...summary, ruleCount: state.Rules?.length ?? 0, isLoggingEnabled }];
        } catch (error) {
          // Deleted since the list was read
          if (isNonexistentItem(error)) return [];
          throw error;
        }
      });
      return rows.flat();
    },

    /** The web ACLs of one scope for the forms of other services, without their rules. */
    listOptions(scope: Scope): Promise<WebAclOptionDto[]> {
      return listWebAclOptions(waf(), scope);
    },

    async countWebAcls(): Promise<number> {
      return (await listSummaries()).length;
    },

    async getWebAcl(key: WafKey): Promise<WebAclDetailDto> {
      const { state } = await readWebAcl(waf, key);
      const webAcl = toWebAcl(state, key.scope);
      return { ...webAcl, tags: await listTags(webAcl.arn), document: toWafJson(state) };
    },

    /** A create that can't protect one of the resources leaves nothing behind. */
    async createWebAcl(input: CreateWebAclInput): Promise<WebAclDto> {
      const leftoverText = `The new web ACL ${input.name} could not be deleted again.`;
      return withReportedRollback(leftoverText, async (onFailure) => {
        const { Summary: summary = {} } = await waf().send(
          new CreateWebACLCommand({
            Name: input.name,
            Scope: input.scope,
            Description: toDescriptionInput(input.description),
            DefaultAction: fromWafJson<DefaultAction>(input.defaultAction),
            VisibilityConfig: {
              CloudWatchMetricsEnabled: input.cloudWatchMetrics,
              SampledRequestsEnabled: input.sampledRequests,
              MetricName: input.metricName,
            },
            Rules: addRules(input.rules),
          }),
        );
        const webAcl = toWebAcl(summary, input.scope);
        onFailure(() =>
          waf().send(
            new DeleteWebACLCommand({ ...toKeyInput(webAcl), LockToken: summary.LockToken }),
          ),
        );
        await associateResources(context, webAcl.arn, input.resources, onFailure);
        return webAcl;
      });
    },

    changeSettings(key: WafKey, edit: SettingsEdit): Promise<void> {
      return saveWebAcl(waf, key, (webAcl) => changeSettings(webAcl, key, edit));
    },

    async deleteWebAcl(key: WafKey): Promise<void> {
      for (let attempt = 1; ; attempt += 1) {
        const { lockToken } = await readWebAcl(waf, key);
        try {
          await waf().send(new DeleteWebACLCommand({ ...toKeyInput(key), LockToken: lockToken }));
          return;
        } catch (error) {
          if (!isStaleLockToken(error) || attempt === MAX_DELETE_ATTEMPTS) throw error;
        }
      }
    },
  };
}

export type WebAclService = ReturnType<typeof createWebAclService>;
