import type { ProviderDetails, ProviderKind, SocialProviderKind } from './identity-pool-types';

export interface ProviderSource {
  kind: ProviderKind;
  label: string;
  /** Under the checkbox of the wizard's first step. */
  trustDescription: string;
  /** Under the container title where the provider is configured. */
  setupDescription: string;
}

/** In the console's order. The setup texts of a provider without a capture follow Google's. */
export const PROVIDER_SOURCES: readonly ProviderSource[] = [
  {
    kind: 'cognito',
    label: 'Amazon Cognito user pool',
    trustDescription:
      'Issue credentials to users who authenticate through an Amazon Cognito user pool. Your users can sign in to a user pool using the built-in user directory or through a third-party identity provider.',
    setupDescription:
      'Configure your Cognito identity pool to accept users that sign in with a Cognito user pool.',
  },
  {
    kind: 'facebook',
    label: 'Facebook',
    trustDescription: 'Exchange AWS credentials for Facebook OAuth tokens.',
    setupDescription: 'Configure Facebook as an identity provider for your identity pool.',
  },
  {
    kind: 'google',
    label: 'Google',
    trustDescription: 'Exchange AWS credentials for Google OAuth tokens.',
    setupDescription:
      'Configure Google as an identity provider for your identity pool. Registration and creation of an app takes about 10 minutes.',
  },
  {
    kind: 'apple',
    label: 'Apple',
    trustDescription: 'Exchange AWS credentials for Apple OAuth tokens.',
    setupDescription: 'Configure Apple as an identity provider for your identity pool.',
  },
  {
    kind: 'amazon',
    label: 'Amazon',
    trustDescription: 'Exchange AWS credentials for Amazon OAuth tokens.',
    setupDescription: 'Configure Amazon as an identity provider for your identity pool.',
  },
  {
    kind: 'twitter',
    label: 'Twitter',
    trustDescription: 'Exchange AWS credentials for Twitter OAuth tokens.',
    setupDescription: 'Configure Twitter as an identity provider for your identity pool.',
  },
  {
    kind: 'oidc',
    label: 'OpenID Connect (OIDC)',
    trustDescription:
      'Exchange AWS credentials for OAuth tokens from a custom OpenIDConnect (OIDC) provider.',
    setupDescription:
      'Amazon Cognito identity pools can trust OIDC identity providers that you configure in AWS IAM.',
  },
  {
    kind: 'saml',
    label: 'SAML',
    trustDescription: 'Exchange AWS credentials for assertions from a custom SAML provider.',
    setupDescription:
      'Amazon Cognito identity pools can trust SAML identity providers that you configure in AWS IAM.',
  },
  {
    kind: 'developer',
    label: 'Custom developer provider',
    trustDescription:
      'Issue credentials to users who authenticate with your own developer provider.',
    setupDescription:
      'Configure your Cognito identity pool to accept users that your own backend signs in.',
  },
];

export interface SocialProviderText {
  /** What the provider calls the ID of an app. */
  idLabel: string;
  registration: string;
  registrationUrl: string;
}

export const SOCIAL_PROVIDERS: Record<SocialProviderKind, SocialProviderText> = {
  facebook: {
    idLabel: 'App ID',
    registration:
      'Register a developer account with Facebook to create an app. Use your Facebook app ID to finish setting up federation for your identity pool.',
    registrationUrl: 'https://docs.aws.amazon.com/cognito/latest/developerguide/facebook.html',
  },
  google: {
    idLabel: 'Client ID',
    registration:
      'Register a developer account with Google to create a project and OAuth 2.0 credentials. Use your Google client ID to finish setting up federation for your identity pool.',
    registrationUrl: 'https://docs.aws.amazon.com/cognito/latest/developerguide/google.html',
  },
  apple: {
    idLabel: 'Services ID',
    registration:
      'Register a developer account with Apple to create a services ID. Use your Apple services ID to finish setting up federation for your identity pool.',
    registrationUrl: 'https://docs.aws.amazon.com/cognito/latest/developerguide/apple.html',
  },
  amazon: {
    idLabel: 'App ID',
    registration:
      'Register a developer account with Amazon to create a security profile. Use the app ID of your security profile to finish setting up federation for your identity pool.',
    registrationUrl: 'https://docs.aws.amazon.com/cognito/latest/developerguide/amazon.html',
  },
  twitter: {
    idLabel: 'Consumer key',
    registration:
      'Register a developer account with Twitter to create an app. Use the consumer key and the consumer secret of your app to finish setting up federation for your identity pool.',
    registrationUrl: 'https://docs.aws.amazon.com/cognito/latest/developerguide/twitter.html',
  },
};

export function isSocialProvider(kind: ProviderKind): kind is SocialProviderKind {
  return kind in SOCIAL_PROVIDERS;
}

export function sourceOf(kind: ProviderKind): ProviderSource {
  const source = PROVIDER_SOURCES.find((candidate) => candidate.kind === kind);
  if (!source) throw new Error(`Unknown identity provider ${kind}`);
  return source;
}

/** The part of a provider that tells it from others of its kind. */
export function providerName(details: ProviderDetails): string {
  switch (details.kind) {
    case 'cognito':
      return details.userPoolId;
    case 'oidc':
    case 'saml':
      // "arn:aws:iam::<account id>:oidc-provider/<name>", and an OIDC name can hold slashes
      return details.arn.slice(details.arn.indexOf('/') + 1);
    case 'developer':
      return details.developerProviderName;
    default:
      return sourceOf(details.kind).label;
  }
}
