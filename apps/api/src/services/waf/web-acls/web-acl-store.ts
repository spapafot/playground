import {
  GetWebACLCommand,
  UpdateWebACLCommand,
  type UpdateWebACLCommandInput,
  type WebACL,
} from '@aws-sdk/client-wafv2';
import { saveWithLock, type LockedState } from '../save-with-lock.js';
import {
  type GetWafClient,
  toDescriptionInput,
  toKeyInput,
  type WafKey,
  withoutMembers,
} from '../waf-common.js';

/**
 * What GetWebACL answers and UpdateWebACL doesn't take. Every other member goes back as it was,
 * also one that Playground doesn't know: UpdateWebACL deletes what a request leaves out.
 */
const READ_ONLY_MEMBERS = [
  'ARN',
  'Capacity',
  'LabelNamespace',
  'ManagedByFirewallManager',
  'PreProcessFirewallManagerRuleGroups',
  'PostProcessFirewallManagerRuleGroups',
  'RetrofittedByFirewallManager',
] as const satisfies readonly (keyof WebACL)[];

export function webAclSubject({ name }: Pick<WafKey, 'name'>): string {
  return `Web ACL ${name}`;
}

export async function readWebAcl(
  getClient: GetWafClient,
  key: WafKey,
): Promise<LockedState<WebACL>> {
  const answer = await getClient().send(new GetWebACLCommand(toKeyInput(key)));
  return { state: answer.WebACL ?? ({} as WebACL), lockToken: answer.LockToken };
}

export function toUpdateInput(
  webAcl: WebACL,
  key: WafKey,
  lockToken: string | undefined,
): UpdateWebACLCommandInput {
  return {
    ...withoutMembers(webAcl, READ_ONLY_MEMBERS),
    ...toKeyInput(key),
    DefaultAction: webAcl.DefaultAction,
    VisibilityConfig: webAcl.VisibilityConfig,
    Description: toDescriptionInput(webAcl.Description),
    LockToken: lockToken,
  };
}

export type WebAclChange = (webAcl: WebACL) => WebACL;

/** The only way to change a web ACL: puts `change` on top of a fresh read. */
export async function saveWebAcl(
  getClient: GetWafClient,
  key: WafKey,
  change: WebAclChange,
): Promise<void> {
  await saveWithLock(
    {
      subject: webAclSubject(key),
      read: () => readWebAcl(getClient, key),
      write: (webAcl, lockToken) =>
        getClient().send(new UpdateWebACLCommand(toUpdateInput(webAcl, key, lockToken))),
    },
    change,
  );
}
