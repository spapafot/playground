import {
  DeleteAccessPointScopeCommand,
  GetAccessPointScopeCommand,
  PutAccessPointScopeCommand,
  type ScopePermission,
} from '@aws-sdk/client-s3-control';
import { z } from 'zod';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';

/** The object operations a scope can allow, in the console's order. */
export const SCOPE_PERMISSIONS = [
  'GetObject',
  'GetObjectAttributes',
  'ListMultipartUploadParts',
  'ListBucket',
  'ListBucketMultipartUploads',
  'PutObject',
  'DeleteObject',
  'AbortMultipartUpload',
] as const satisfies readonly ScopePermission[];

// S3 counts every prefix of one scope together against this limit
const MAX_SCOPE_PREFIX_CHARACTERS = 512;

export const accessPointScopeSchema = z.object({
  prefixes: z
    .array(z.string().min(1))
    .refine(
      (prefixes) => prefixes.join('').length <= MAX_SCOPE_PREFIX_CHARACTERS,
      `All prefixes together can have at most ${MAX_SCOPE_PREFIX_CHARACTERS} characters`,
    ),
  permissions: z.array(z.enum(SCOPE_PERMISSIONS)),
});

export const saveScopeSchema = accessPointScopeSchema.extend({
  /** The scope as the page last read it. */
  loaded: accessPointScopeSchema.optional(),
});

export type AccessPointScope = z.infer<typeof accessPointScopeSchema>;

export function hasScope(scope: AccessPointScope | undefined): scope is AccessPointScope {
  return Boolean(scope && (scope.prefixes.length > 0 || scope.permissions.length > 0));
}

export function toSdkScope(scope: AccessPointScope) {
  return {
    Prefixes: scope.prefixes.length > 0 ? scope.prefixes : undefined,
    Permissions: scope.permissions.length > 0 ? scope.permissions : undefined,
  };
}

export async function getAccessPointScope(
  context: S3AreaContext,
  name: string,
): Promise<AccessPointScope> {
  const AccountId = await context.accountId();
  const { Scope } = await context
    .s3Control()
    .send(new GetAccessPointScopeCommand({ AccountId, Name: name }));
  return {
    prefixes: Scope?.Prefixes ?? [],
    permissions: (Scope?.Permissions ?? []).filter((permission) =>
      (SCOPE_PERMISSIONS as readonly string[]).includes(permission),
    ) as AccessPointScope['permissions'],
  };
}

/** Stores the scope, or removes it when it limits nothing, which opens the whole bucket. */
export async function putAccessPointScope(
  context: S3AreaContext,
  name: string,
  scope: AccessPointScope,
  loaded?: AccessPointScope,
): Promise<void> {
  if (loaded) {
    const current = await getAccessPointScope(context, name);
    assertLoadedState(`The scope of the access point "${name}"`, loaded, current);
  }
  const AccountId = await context.accountId();
  if (!hasScope(scope)) {
    await context.s3Control().send(new DeleteAccessPointScopeCommand({ AccountId, Name: name }));
    return;
  }
  await context
    .s3Control()
    .send(new PutAccessPointScopeCommand({ AccountId, Name: name, Scope: toSdkScope(scope) }));
}
