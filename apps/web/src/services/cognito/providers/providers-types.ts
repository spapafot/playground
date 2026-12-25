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
  /** Cognito's own keys (client_id, authorize_scopes, MetadataFile...), secrets included. */
  providerDetails: Record<string, string>;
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
  /** The mapping and identifiers that the form was opened with, for those that changed. */
  loaded?: Partial<Pick<IdentityProviderDetail, 'attributeMapping' | 'idpIdentifiers'>>;
}

/** The LambdaConfig members the Add and Edit Lambda trigger pages offer. */
export const EDITABLE_TRIGGERS = [
  'PreSignUp',
  'PostConfirmation',
  'PreAuthentication',
  'PostAuthentication',
  'PreTokenGeneration',
  'CustomMessage',
  'DefineAuthChallenge',
  'CreateAuthChallenge',
  'VerifyAuthChallengeResponse',
  'UserMigration',
] as const;
export type EditableTrigger = (typeof EDITABLE_TRIGGERS)[number];

/** A pool configured elsewhere can also hold the custom senders, which Playground can remove. */
export type RemovableTrigger = EditableTrigger | 'CustomEmailSender' | 'CustomSMSSender';

export type TriggerEventVersion = 'V1_0' | 'V2_0' | 'V3_0';

export interface LambdaTriggerAttachment {
  lambdaArn: string;
  /** Only for PreTokenGeneration. */
  lambdaVersion?: TriggerEventVersion;
  /** The trigger as the form was opened with it, empty for a new one. */
  loaded: LambdaTrigger[];
}

/** A Lambda function as the trigger picker lists it. */
export interface LambdaFunctionOption {
  functionName: string;
  functionArn: string;
}
