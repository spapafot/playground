import {
  type AdvancedSecurityEnabledModeType,
  type AdvancedSecurityModeType,
  type CognitoIdentityProviderClient,
} from '@aws-sdk/client-cognito-identity-provider';
import type { WAFV2Client } from '@aws-sdk/client-wafv2';
import { getWebAcl, setWebAcl, type WebAclSummary } from '../../ec2/load-balancers/web-acls.js';
import { getUserPoolArn } from '../user-pool-arn.js';
import { updateUserPool } from '../user-pool-update.js';

export interface ThreatProtectionModes {
  standardAuthMode: AdvancedSecurityModeType;
  /** Cognito has no way back to "off" once custom authentication is evaluated. */
  customAuthMode: AdvancedSecurityEnabledModeType;
}

export type EncryptionKey =
  { keyType: 'AWS_OWNED_KEY' } | { keyType: 'CUSTOMER_MANAGED_KEY'; kmsKeyArn: string };

export async function setThreatProtectionModes(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  { standardAuthMode, customAuthMode }: Partial<ThreatProtectionModes>,
): Promise<void> {
  await updateUserPool(client, userPoolId, ({ UserPoolAddOns: current }) => ({
    UserPoolAddOns: {
      AdvancedSecurityMode: standardAuthMode ?? current?.AdvancedSecurityMode ?? 'OFF',
      AdvancedSecurityAdditionalFlows: customAuthMode
        ? { CustomAuthMode: customAuthMode }
        : current?.AdvancedSecurityAdditionalFlows,
    },
  }));
}

/** Cognito checks that the key policy lets it use the key. */
export async function setEncryptionKey(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  key: EncryptionKey,
): Promise<void> {
  await updateUserPool(client, userPoolId, {
    KeyConfiguration: {
      KeyType: key.keyType,
      KmsKeyArn: key.keyType === 'CUSTOMER_MANAGED_KEY' ? key.kmsKeyArn : undefined,
    },
  });
}

interface WebAclClients {
  cognito: CognitoIdentityProviderClient;
  wafv2: WAFV2Client;
}

export async function getPoolWebAcl(
  { cognito, wafv2 }: WebAclClients,
  userPoolId: string,
): Promise<WebAclSummary | null> {
  return getWebAcl(wafv2, await getUserPoolArn(cognito, userPoolId));
}

export async function setPoolWebAcl(
  { cognito, wafv2 }: WebAclClients,
  userPoolId: string,
  webAclArn: string | null,
): Promise<void> {
  await setWebAcl(wafv2, await getUserPoolArn(cognito, userPoolId), webAclArn);
}
