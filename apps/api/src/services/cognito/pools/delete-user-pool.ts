import {
  type CognitoIdentityProviderClient,
  CreateUserPoolDomainCommand,
  DeleteUserPoolCommand,
  DeleteUserPoolDomainCommand,
  DescribeUserPoolCommand,
  DescribeUserPoolDomainCommand,
  type UserPoolType,
} from '@aws-sdk/client-cognito-identity-provider';
import type { WAFV2Client } from '@aws-sdk/client-wafv2';
import { deleteWithoutWebAcl } from '../../ec2/load-balancers/web-acls.js';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { type OnFailure, withReportedRollback } from '../../shared/reported-rollback.js';
import { CognitoSettingsRequestError } from '../authentication/authentication-errors.js';
import { listReplicas } from '../replicas/replicas-service.js';

const POOL_LEFTOVER_TEXT = 'The user pool still exists.';

function domainsOf(pool: UserPoolType): string[] {
  return [pool.Domain, pool.CustomDomain].filter((domain) => domain !== undefined);
}

/** What the refused deletion of a pool puts back: a domain keeps its name and its settings. */
async function deleteDomain(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  domain: string,
  onFailure: OnFailure,
): Promise<void> {
  const { DomainDescription } = await client.send(
    new DescribeUserPoolDomainCommand({ Domain: domain }),
  );
  await client.send(new DeleteUserPoolDomainCommand({ UserPoolId: userPoolId, Domain: domain }));
  onFailure(
    () =>
      client.send(
        new CreateUserPoolDomainCommand({
          UserPoolId: userPoolId,
          Domain: domain,
          ManagedLoginVersion: DomainDescription?.ManagedLoginVersion,
          CustomDomainConfig: DomainDescription?.CustomDomainConfig,
          Routing: DomainDescription?.Routing,
        }),
      ),
    `The domain ${domain} was deleted and could not be created again.`,
  );
}

/**
 * The domains to delete before the pool. A pool that Cognito refuses for another reason keeps
 * them, so that the refusal changes nothing.
 */
async function domainsToDelete(
  client: CognitoIdentityProviderClient,
  pool: UserPoolType,
  confirmedDomains: readonly string[],
): Promise<string[]> {
  const domains = domainsOf(pool);
  // Deletion protection: DeleteUserPool itself answers why it refuses
  if (domains.length === 0 || pool.DeletionProtection === 'ACTIVE') return [];
  if (domains.some((domain) => !confirmedDomains.includes(domain))) {
    throw changedSinceOpenedError('The domain of the user pool');
  }
  const replicas = await listReplicas(client, pool.Id ?? '');
  if (replicas.some(({ role }) => role === 'SECONDARY')) {
    throw new CognitoSettingsRequestError(
      'InvalidParameterException',
      'Delete the replicas of the user pool in the other Regions before you delete the user pool.',
    );
  }
  return domains;
}

/**
 * Cognito refuses to delete a pool that has a domain. `confirmedDomains` are the domains that the
 * user agreed to delete with it; a pool with another domain is refused before anything changes.
 *
 * The web ACL comes off first: the emulator keeps the association of a deleted user pool.
 */
export async function deleteUserPool(
  client: CognitoIdentityProviderClient,
  wafv2: WAFV2Client,
  userPoolId: string,
  confirmedDomains: readonly string[],
): Promise<void> {
  const { UserPool } = await client.send(new DescribeUserPoolCommand({ UserPoolId: userPoolId }));
  if (!UserPool?.Arn) throw new Error(`DescribeUserPool returned no ARN for ${userPoolId}.`);
  const domains = await domainsToDelete(client, UserPool, confirmedDomains);
  await deleteWithoutWebAcl(wafv2, UserPool.Arn, () =>
    withReportedRollback(POOL_LEFTOVER_TEXT, async (onFailure) => {
      for (const domain of domains) await deleteDomain(client, userPoolId, domain, onFailure);
      await client.send(new DeleteUserPoolCommand({ UserPoolId: userPoolId }));
    }),
  );
}
