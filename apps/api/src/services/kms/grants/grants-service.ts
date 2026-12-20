import {
  CreateGrantCommand,
  type GrantListEntry,
  type GrantOperation,
  paginateListGrants,
  RetireGrantCommand,
  RevokeGrantCommand,
} from '@aws-sdk/client-kms';
import { describeKeyMetadata, type KmsServiceOptions, toIso } from '../kms-common.js';

export interface Grant {
  grantId: string;
  /** "" when the grant has no name. */
  name: string;
  granteePrincipal: string;
  retiringPrincipal: string | null;
  operations: string[];
  encryptionContextEquals: Record<string, string>;
  encryptionContextSubset: Record<string, string>;
  creationDate: string | null;
}

export interface CreateGrantInput {
  granteePrincipal: string;
  retiringPrincipal?: string | undefined;
  operations: string[];
  name?: string | undefined;
  encryptionContextEquals?: Record<string, string> | undefined;
  encryptionContextSubset?: Record<string, string> | undefined;
}

export interface CreatedGrant {
  grantId: string;
  grantToken: string;
}

function isEmpty(map: Record<string, string> | undefined): boolean {
  return map === undefined || Object.keys(map).length === 0;
}

export function toGrant(entry: GrantListEntry): Grant {
  return {
    grantId: entry.GrantId ?? '',
    name: entry.Name ?? '',
    granteePrincipal: entry.GranteePrincipal ?? '',
    retiringPrincipal: entry.RetiringPrincipal ?? null,
    operations: entry.Operations ?? [],
    encryptionContextEquals: entry.Constraints?.EncryptionContextEquals ?? {},
    encryptionContextSubset: entry.Constraints?.EncryptionContextSubset ?? {},
    creationDate: toIso(entry.CreationDate),
  };
}

export function createGrantsService({ getClient }: KmsServiceOptions) {
  async function listGrants(keyId: string): Promise<Grant[]> {
    const grants: Grant[] = [];
    for await (const page of paginateListGrants({ client: getClient() }, { KeyId: keyId })) {
      grants.push(...(page.Grants ?? []).map(toGrant));
    }
    return grants;
  }

  async function createGrant(keyId: string, input: CreateGrantInput): Promise<CreatedGrant> {
    const hasConstraints =
      !isEmpty(input.encryptionContextEquals) || !isEmpty(input.encryptionContextSubset);
    const response = await getClient().send(
      new CreateGrantCommand({
        KeyId: keyId,
        GranteePrincipal: input.granteePrincipal,
        RetiringPrincipal: input.retiringPrincipal || undefined,
        Operations: input.operations as GrantOperation[],
        Name: input.name || undefined,
        Constraints: hasConstraints
          ? {
              EncryptionContextEquals: isEmpty(input.encryptionContextEquals)
                ? undefined
                : input.encryptionContextEquals,
              EncryptionContextSubset: isEmpty(input.encryptionContextSubset)
                ? undefined
                : input.encryptionContextSubset,
            }
          : undefined,
      }),
    );
    return { grantId: response.GrantId ?? '', grantToken: response.GrantToken ?? '' };
  }

  /** RetireGrant takes the key's ARN, not its ID, with a grant ID. */
  async function retireGrant(keyId: string, grantId: string): Promise<void> {
    const metadata = await describeKeyMetadata(getClient(), keyId);
    await getClient().send(new RetireGrantCommand({ KeyId: metadata.Arn, GrantId: grantId }));
  }

  async function revokeGrant(keyId: string, grantId: string): Promise<void> {
    await getClient().send(new RevokeGrantCommand({ KeyId: keyId, GrantId: grantId }));
  }

  return { listGrants, createGrant, retireGrant, revokeGrant };
}

export type GrantsService = ReturnType<typeof createGrantsService>;
