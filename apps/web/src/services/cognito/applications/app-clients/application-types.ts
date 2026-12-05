import type { CreateAppClientInput, ExplicitAuthFlow } from '../applications-types';
import { COGNITO_PROVIDER } from './app-client-options';
import { type ClientSettingsFormState, toClientSettings } from './client-settings-form';

export type ApplicationType = 'traditional' | 'spa' | 'mobile' | 'm2m';

interface ApplicationTypeOption {
  value: ApplicationType;
  label: string;
  description: string;
  generateSecret: boolean;
  explicitAuthFlows: ExplicitAuthFlow[];
}

const USER_SIGN_IN_FLOWS: ExplicitAuthFlow[] = [
  'ALLOW_USER_AUTH',
  'ALLOW_USER_SRP_AUTH',
  'ALLOW_REFRESH_TOKEN_AUTH',
];
/** The scopes the console's quick setup gives a client that signs users in. */
const USER_SIGN_IN_SCOPES = ['openid', 'email', 'phone'];

/** The set-up wizard's tiles and what each one presets on the new client. */
export const APPLICATION_TYPES: readonly ApplicationTypeOption[] = [
  {
    value: 'traditional',
    label: 'Traditional web application',
    description:
      'An application hosted on a webserver. Uses redirects and separate pages to display ' +
      'information. Examples are Java, Python, nodeJS.',
    generateSecret: true,
    explicitAuthFlows: USER_SIGN_IN_FLOWS,
  },
  {
    value: 'spa',
    label: 'Single-page application (SPA)',
    description:
      'A website with a single URL that updates content based on user interaction. Examples ' +
      'are JavaScript, Angular, React.',
    generateSecret: false,
    explicitAuthFlows: USER_SIGN_IN_FLOWS,
  },
  {
    value: 'mobile',
    label: 'Mobile app',
    description: 'An app built with a mobile SDK. Examples are Android, iOS.',
    generateSecret: false,
    explicitAuthFlows: USER_SIGN_IN_FLOWS,
  },
  {
    value: 'm2m',
    label: 'Machine-to-machine application',
    description:
      'Platform-independent server-to-server communications without user interaction. ' +
      'Authorizes API access with OAuth 2.0 scopes.',
    generateSecret: true,
    explicitAuthFlows: ['ALLOW_REFRESH_TOKEN_AUTH'],
  },
];

export function applicationTypeOption(type: ApplicationType): ApplicationTypeOption {
  const option = APPLICATION_TYPES.find((candidate) => candidate.value === type);
  if (!option) throw new Error(`Unknown application type ${type}`);
  return option;
}

export interface CreateAppClientFormValues {
  applicationType: ApplicationType;
  clientName: string;
  returnUrl: string;
  /** Machine-to-machine only: "<resource server identifier>/<scope name>". */
  customScopes: string[];
  settings: ClientSettingsFormState;
}

/**
 * A client that signs users in gets the authorization code flow when it has a return URL, as
 * the console's quick setup does; without one it has no OAuth flows (Cognito needs a callback
 * URL for the code flow). A machine-to-machine client uses client credentials.
 */
export function toCreateAppClientInput(values: CreateAppClientFormValues): CreateAppClientInput {
  const option = applicationTypeOption(values.applicationType);
  const base: CreateAppClientInput = {
    ...toClientSettings(values.settings),
    clientName: values.clientName.trim(),
    generateSecret: option.generateSecret,
  };
  if (values.applicationType === 'm2m') {
    return {
      ...base,
      allowedOAuthFlows: ['client_credentials'],
      allowedOAuthScopes: values.customScopes,
    };
  }
  const returnUrl = values.returnUrl.trim();
  if (!returnUrl) return { ...base, supportedIdentityProviders: [COGNITO_PROVIDER] };
  return {
    ...base,
    callbackUrls: [returnUrl],
    supportedIdentityProviders: [COGNITO_PROVIDER],
    allowedOAuthFlows: ['code'],
    allowedOAuthScopes: USER_SIGN_IN_SCOPES,
  };
}
