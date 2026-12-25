import type { UserPoolDetail } from '../../cognito-types';
import type { AppClientDetail } from '../applications-types';
import { emulatorDomainUrl, tokenIssuer } from '../login-urls';
import { BROWSER_PLATFORMS } from './browser-platforms';
import type { GuidePlatform, GuideValues } from './guide-types';
import { MACHINE_PLATFORMS } from './machine-platforms';
import { MOBILE_PLATFORMS } from './mobile-platforms';
import { WEB_PLATFORMS } from './web-platforms';

type GuideClient = Pick<
  AppClientDetail,
  | 'clientId'
  | 'hasClientSecret'
  | 'callbackUrls'
  | 'logoutUrls'
  | 'allowedOAuthFlows'
  | 'allowedOAuthScopes'
>;

const DEFAULT_SCOPES = ['openid', 'email', 'phone'];

export function isMachineClient(appClient: Pick<AppClientDetail, 'allowedOAuthFlows'>): boolean {
  return appClient.allowedOAuthFlows.includes('client_credentials');
}

/**
 * Cognito does not store the application type that a client was created for, so the settings of
 * the client tell which platforms fit.
 */
export function platformsOf(appClient: GuideClient): readonly GuidePlatform[] {
  if (isMachineClient(appClient)) return MACHINE_PLATFORMS;
  if (appClient.hasClientSecret) return WEB_PLATFORMS;
  return [...BROWSER_PLATFORMS, ...MOBILE_PLATFORMS];
}

/** `caFile` is unknown until the API has answered where the emulator keeps its files. */
export function toGuideValues(
  pool: UserPoolDetail,
  appClient: GuideClient,
  caFile: string | undefined,
): GuideValues {
  const { port } = new URL(pool.openIdConfigurationUrl);
  const scopes = appClient.allowedOAuthScopes;
  return {
    issuer: tokenIssuer(pool),
    signingKeysUrl: pool.tokenSigningKeyUrl,
    domainUrl: emulatorDomainUrl(pool) ?? '<domain URL>',
    clientId: appClient.clientId,
    returnUrl: appClient.callbackUrls[0] ?? '<return URL>',
    signOutUrl: appClient.logoutUrls[0] ?? '<allowed sign-out URL>',
    scopes: scopes.length > 0 ? scopes : DEFAULT_SCOPES,
    caCertificatePath: caFile ?? "<path of the emulator's ca.pem>",
    emulatorPort: port,
  };
}
