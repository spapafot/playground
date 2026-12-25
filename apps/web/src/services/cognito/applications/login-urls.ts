import { DEFAULT_REGION } from '../../../config';
import type { UserPoolDetail } from '../cognito-types';
import type { AppClientDetail } from './applications-types';

type PoolUrls = Pick<UserPoolDetail, 'openIdConfigurationUrl' | 'domain' | 'customDomain'>;
type LoginClient = Pick<
  AppClientDetail,
  'clientId' | 'callbackUrls' | 'allowedOAuthFlows' | 'allowedOAuthScopes'
>;

/**
 * The issuer that the pool's tokens name. The emulator writes the one of AWS, not the one of its
 * own discovery document, so a library that checks tokens needs it spelled out.
 */
export function tokenIssuer(pool: Pick<UserPoolDetail, 'id' | 'issuerType'>): string {
  const host = pool.issuerType === 'UPDATED' ? 'issuer-cognito-idp' : 'cognito-idp';
  return `https://${host}.${DEFAULT_REGION}.amazonaws.com/${pool.id}`;
}

/**
 * Where the emulator serves the login pages and the OAuth endpoints of the pool's domain: below
 * its own address, as the domain's real host name leads to AWS. Null for a pool without a domain.
 */
export function emulatorDomainUrl(pool: PoolUrls): string | null {
  const domain = pool.domain ?? pool.customDomain;
  return domain ? `${new URL(pool.openIdConfigurationUrl).origin}/${domain}` : null;
}

/** Null when the pool or the client lacks what the login page needs. */
export function loginPageUrl(pool: PoolUrls, appClient: LoginClient): string | null {
  const domainUrl = emulatorDomainUrl(pool);
  const [redirectUri] = appClient.callbackUrls;
  const flow = appClient.allowedOAuthFlows.find((name) => name !== 'client_credentials');
  if (!domainUrl || !redirectUri || !flow) return null;
  const query = new URLSearchParams({
    client_id: appClient.clientId,
    response_type: flow === 'code' ? 'code' : 'token',
    scope: appClient.allowedOAuthScopes.join(' '),
    redirect_uri: redirectUri,
  });
  return `${domainUrl}/login?${query.toString()}`;
}
