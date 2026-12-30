import { WEB_ACL_LABEL, WEB_ACL_LIST_TITLE } from '../waf-labels';
import { wafPaths } from '../waf-paths';
import type { RuleHolderKind, WafKey } from '../waf-types';

/** The web ACL or rule group that a panel about rules or response bodies belongs to. */
export interface RuleHolderRef {
  kind: RuleHolderKind;
  key: WafKey;
}

interface RuleHolderTexts {
  /** In a sentence, for example "rule group". */
  label: string;
  list: { href: string; text: string };
}

export const RULE_HOLDER_TEXTS: Readonly<Record<RuleHolderKind, RuleHolderTexts>> = {
  'web-acls': {
    label: WEB_ACL_LABEL,
    list: { href: wafPaths.webAcls, text: WEB_ACL_LIST_TITLE },
  },
  'rule-groups': {
    label: 'rule group',
    list: { href: wafPaths.ruleGroups, text: 'Rule groups' },
  },
};
