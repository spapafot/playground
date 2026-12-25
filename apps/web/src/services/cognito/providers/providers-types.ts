/** Shapes of the providers area's API; mirrors apps/api/src/services/cognito/providers. */

import type { LambdaTrigger } from '../cognito-types';

export const PROVIDER_TYPES = [
  'Google',
  'Facebook',
  'LoginWithAmazon',
  'SignInWithApple',
  'SAML',
  'OIDC',
] as const;
export type ProviderType = (typeof PROVIDER_TYPES)[number];

export interface IdentityProviderSummary {
  providerName: string;
  /** One of PROVIDER_TYPES for every provider the emulator creates. */
  providerType: string;
  creationDate: string | null;
  lastModifiedDate: string | null;
}

export interface IdentityProviderDetail extends IdentityProviderSummary {
  /** Cognito's own keys (client_id, authorize_scopes, MetadataFile...) without the secrets. */
  providerDetails: Record<string, string>;
  /** The secrets that Cognito holds: their keys, as the API gives no values. */
  storedSecrets: ('client_secret' | 'private_key')[];
  /** User pool attribute to provider attribute, "username" included. */
  attributeMapping: Record<string, string>;
  idpIdentifiers: string[];
}

export interface IdentityProviderInput {
  providerType: ProviderType;
  providerName: string;
  providerDetails: Record<string, string>;
  attributeMapping: Record<string, string>;
  idpIdentifiers: string[];
}

/** What the edit form saves: the changed settings only. The API keeps the username mapping. */
export interface IdentityProviderChanges {
  providerType: ProviderType;
  /** The changed keys; null removes one. */
  providerDetails?: Record<string, string | null>;
  attributeMapping?: Record<string, string>;
  idpIdentifiers?: string[];
  /** What the form was opened with: the details with the mapping, and the identifiers. */
  loaded?: Partial<
    Pick<IdentityProviderDetail, 'providerDetails' | 'attributeMapping' | 'idpIdentifiers'>
  >;
}

/** The triggers by their LambdaConfig member. */
export const LAMBDA_TRIGGERS = [
  'PreSignUp',
  'PostConfirmation',
  'PreAuthentication',
  'PostAuthentication',
  'PreTokenGeneration',
  'CustomMessage',
  'CustomEmailSender',
  'CustomSMSSender',
  'DefineAuthChallenge',
  'CreateAuthChallenge',
  'VerifyAuthChallengeResponse',
  'UserMigration',
  'InboundFederation',
] as const;
export type LambdaTriggerName = (typeof LAMBDA_TRIGGERS)[number];

export type TriggerEventVersion = 'V1_0' | 'V2_0' | 'V3_0';

export interface LambdaTriggerAttachment {
  lambdaArn: string;
  /** Only for PreTokenGeneration. */
  lambdaVersion?: TriggerEventVersion;
  /** Only for the custom senders, which share it. */
  kmsKeyArn?: string;
  /** The trigger as the form was opened with it, empty for a new one. */
  loaded: LambdaTrigger[];
  /** The pool's key at that time, for the custom senders. */
  loadedKmsKeyArn?: string | null;
}

/** A Lambda function as the trigger picker lists it. */
export interface LambdaFunctionOption {
  functionName: string;
  functionArn: string;
}
