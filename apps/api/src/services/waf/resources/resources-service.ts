import {
  AssociateWebACLCommand,
  DisassociateWebACLCommand,
  GetWebACLForResourceCommand,
  ListResourcesForWebACLCommand,
  type Scope,
} from '@aws-sdk/client-wafv2';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { readEach } from '../../shared/read-each.js';
import { type OnFailure, withReportedRollback } from '../../shared/reported-rollback.js';
import type { WafContext } from '../waf-context.js';
import {
  listProtectableResources,
  type ProtectableResource,
  type ProtectableType,
  RESOURCE_TYPES,
} from './protectable-resources.js';

/** The web ACL that a resource has now. */
export interface ResourceWebAclDto {
  arn: string;
  name: string;
}

export interface ResourceCandidateDto extends ProtectableResource {
  /** A resource has one web ACL: adding it to another takes it away from this one. */
  webAcl: ResourceWebAclDto | null;
}

export interface ProtectedResourceDto {
  arn: string;
  /** Null for a resource that no longer exists. */
  name: string | null;
  type: ProtectableType;
}

/** A resource to protect, with the web ACL that it had when the page showed it. */
export interface ResourceChoice {
  arn: string;
  webAclArn: string | null;
}

async function getWebAclOf(
  { waf }: WafContext,
  resourceArn: string,
): Promise<ResourceWebAclDto | null> {
  const { WebACL: webAcl } = await waf().send(
    new GetWebACLForResourceCommand({ ResourceArn: resourceArn }),
  );
  return webAcl?.ARN ? { arn: webAcl.ARN, name: webAcl.Name ?? '' } : null;
}

async function setWebAcl(
  { waf }: WafContext,
  resourceArn: string,
  webAclArn: string | null,
): Promise<void> {
  if (webAclArn === null) {
    await waf().send(new DisassociateWebACLCommand({ ResourceArn: resourceArn }));
    return;
  }
  await waf().send(new AssociateWebACLCommand({ ResourceArn: resourceArn, WebACLArn: webAclArn }));
}

async function listAssociatedArns(
  { waf }: WafContext,
  webAclArn: string,
  scope: Scope,
): Promise<{ arn: string; type: ProtectableType }[]> {
  const lists = await Promise.all(
    RESOURCE_TYPES[scope].map(async (type: ProtectableType) => {
      const { ResourceArns: arns = [] } = await waf().send(
        new ListResourcesForWebACLCommand({ WebACLArn: webAclArn, ResourceType: type }),
      );
      return arns.map((arn) => ({ arn, type }));
    }),
  );
  return lists.flat();
}

/**
 * Puts the web ACL on each resource. Refused before the first one when a resource has another web
 * ACL than the page said, so nobody loses a protection unasked. `onFailure` gets the way back.
 */
export async function associateResources(
  context: WafContext,
  webAclArn: string,
  choices: readonly ResourceChoice[],
  onFailure: OnFailure,
): Promise<void> {
  const current = await readEach(choices, ({ arn }) => getWebAclOf(context, arn));
  choices.forEach((choice, index) => {
    const now = current[index]?.arn ?? null;
    if (now === choice.webAclArn || now === webAclArn) return;
    throw changedSinceOpenedError(`The web ACL of ${choice.arn}`);
  });
  for (const [index, { arn }] of choices.entries()) {
    const before = current[index]?.arn;
    if (before === webAclArn) continue;
    await setWebAcl(context, arn, webAclArn);
    onFailure(
      () => setWebAcl(context, arn, before ?? null),
      `The new web ACL could not be taken off ${arn} again.`,
    );
  }
}

export function createResourcesService(context: WafContext) {
  return {
    async listCandidates(scope: Scope): Promise<ResourceCandidateDto[]> {
      const resources = await listProtectableResources(context, scope);
      return readEach(resources, async (resource) => ({
        ...resource,
        webAcl: await getWebAclOf(context, resource.arn),
      }));
    },

    /** The emulator also lists load balancers, user pools and apps that were deleted. */
    async listProtected(webAclArn: string, scope: Scope): Promise<ProtectedResourceDto[]> {
      const [associated, existing] = await Promise.all([
        listAssociatedArns(context, webAclArn, scope),
        listProtectableResources(context, scope),
      ]);
      const names = new Map(existing.map(({ arn, name }) => [arn, name]));
      return associated.map(({ arn, type }) => ({ arn, type, name: names.get(arn) ?? null }));
    },

    associate(webAclArn: string, choices: readonly ResourceChoice[]): Promise<void> {
      return withReportedRollback('Reload the page to see what it protects now.', (onFailure) =>
        associateResources(context, webAclArn, choices, onFailure),
      );
    },

    /** Refused when the resource has another web ACL by now, which would lose its protection. */
    async disassociate(webAclArn: string, resourceArn: string): Promise<void> {
      const webAcl = await getWebAclOf(context, resourceArn);
      if (webAcl && webAcl.arn !== webAclArn) {
        throw changedSinceOpenedError(`The web ACL of ${resourceArn}`);
      }
      await setWebAcl(context, resourceArn, null);
    },
  };
}

export type ResourcesService = ReturnType<typeof createResourcesService>;
