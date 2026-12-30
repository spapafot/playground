import {
  AssociateWebACLCommand,
  DisassociateWebACLCommand,
  GetWebACLForResourceCommand,
  ListResourcesForWebACLCommand,
  type Scope,
} from '@aws-sdk/client-wafv2';
import {
  listDistributionArnsOf,
  nameFromWebAclArn,
  readWebAclArn,
  saveWebAclArn,
} from '../../cloudfront/security/web-acl-store.js';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { readEach } from '../../shared/read-each.js';
import { type OnFailure, withReportedRollback } from '../../shared/reported-rollback.js';
import type { WafContext } from '../waf-context.js';
import {
  DISTRIBUTION_TYPE,
  LISTED_TYPES,
  listProtectableResources,
  type ProtectableResource,
  type ProtectableType,
} from './protectable-resources.js';

const DISTRIBUTION_ARN = /^arn:[^:]+:cloudfront::\d+:distribution\/(?<id>[^/]+)$/;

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

/** Null for the ARN of another resource. */
function distributionIdFromArn(arn: string): string | null {
  return DISTRIBUTION_ARN.exec(arn)?.groups?.['id'] ?? null;
}

function toDistributionWebAcl(arn: string | null): ResourceWebAclDto | null {
  return arn ? { arn, name: nameFromWebAclArn(arn) } : null;
}

async function getWebAclOf(
  context: WafContext,
  resourceArn: string,
): Promise<ResourceWebAclDto | null> {
  const distributionId = distributionIdFromArn(resourceArn);
  if (distributionId) {
    return toDistributionWebAcl(await readWebAclArn(context.cloudFront(), distributionId));
  }
  const { WebACL: webAcl } = await context
    .waf()
    .send(new GetWebACLForResourceCommand({ ResourceArn: resourceArn }));
  return webAcl?.ARN ? { arn: webAcl.ARN, name: webAcl.Name ?? '' } : null;
}

/**
 * As `changedSinceOpenedError`, with what the resource has now in place of the advice to open the
 * page again: the pages show it too, and lose what the user entered when they are opened again.
 */
function changedWebAclError(resourceArn: string, now: ResourceWebAclDto | null): Error {
  const error = changedSinceOpenedError(`The web ACL of ${resourceArn}`);
  const state = now ? `the web ACL ${now.name}` : 'no web ACL';
  error.message = `${resourceArn} has ${state} now, which changed since you opened this page. Nothing was saved.`;
  return error;
}

/** `before` is the web ACL that the resource has now. */
async function setWebAcl(
  context: WafContext,
  resourceArn: string,
  webAclArn: string | null,
  before: string | null,
): Promise<void> {
  const { waf, cloudFront } = context;
  const distributionId = distributionIdFromArn(resourceArn);
  if (distributionId) {
    await saveWebAclArn(cloudFront, distributionId, webAclArn, before);
    return;
  }
  if (webAclArn === null) {
    await waf().send(new DisassociateWebACLCommand({ ResourceArn: resourceArn }));
    return;
  }
  await waf().send(new AssociateWebACLCommand({ ResourceArn: resourceArn, WebACLArn: webAclArn }));
}

interface AssociatedResource {
  arn: string;
  type: ProtectableType;
}

async function listAssociated(
  context: WafContext,
  webAclArn: string,
  scope: Scope,
): Promise<AssociatedResource[]> {
  const lists = LISTED_TYPES[scope].map(async (type): Promise<AssociatedResource[]> => {
    const { ResourceArns: arns = [] } = await context
      .waf()
      .send(new ListResourcesForWebACLCommand({ WebACLArn: webAclArn, ResourceType: type }));
    return arns.map((arn) => ({ arn, type }));
  });
  if (scope === 'REGIONAL') return (await Promise.all(lists)).flat();
  const distributions = listDistributionArnsOf(context.cloudFront(), webAclArn).then((arns) =>
    arns.map((arn): AssociatedResource => ({ arn, type: DISTRIBUTION_TYPE })),
  );
  return (await Promise.all([distributions, ...lists])).flat();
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
    const now = current[index] ?? null;
    const nowArn = now?.arn ?? null;
    if (nowArn === choice.webAclArn || nowArn === webAclArn) return;
    throw changedWebAclError(choice.arn, now);
  });
  for (const [index, { arn }] of choices.entries()) {
    const before = current[index]?.arn ?? null;
    if (before === webAclArn) continue;
    await setWebAcl(context, arn, webAclArn, before);
    onFailure(
      () => setWebAcl(context, arn, before, webAclArn),
      `The new web ACL could not be taken off ${arn} again.`,
    );
  }
}

export function createResourcesService(context: WafContext) {
  return {
    async listCandidates(scope: Scope): Promise<ResourceCandidateDto[]> {
      const resources = await listProtectableResources(context, scope);
      return readEach(resources, async ({ webAclArn, ...resource }) => ({
        ...resource,
        webAcl:
          webAclArn === undefined
            ? await getWebAclOf(context, resource.arn)
            : toDistributionWebAcl(webAclArn),
      }));
    },

    /** The emulator also lists load balancers, user pools and apps that were deleted. */
    async listProtected(webAclArn: string, scope: Scope): Promise<ProtectedResourceDto[]> {
      const [associated, existing] = await Promise.all([
        listAssociated(context, webAclArn, scope),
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
      await setWebAcl(context, resourceArn, null, webAcl?.arn ?? null);
    },
  };
}

export type ResourcesService = ReturnType<typeof createResourcesService>;
