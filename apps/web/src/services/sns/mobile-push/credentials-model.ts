import type { Platform, PlatformCredentials } from './mobile-push-types';

/** The push services the console lists. Apple's sandbox is a checkbox, not a choice of its own. */
export type PushService = Exclude<Platform, 'APNS_SANDBOX'>;

export type CredentialKey = keyof PlatformCredentials;

export interface CredentialField {
  key: CredentialKey;
  label: string;
  description?: string;
  /** Certificates, private keys and JSON files take a text area. */
  isMultiline?: boolean;
}

export interface AuthenticationMethod {
  id: string;
  label: string;
  fields: CredentialField[];
}

export interface CredentialValues {
  methodId: string;
  texts: Partial<Record<CredentialKey, string>>;
}

export const PUSH_SERVICE_LABELS: Record<Platform, string> = {
  ADM: 'Amazon Device Messaging (ADM)',
  APNS: 'Apple iOS/VoIP/macOS',
  APNS_SANDBOX: 'Apple iOS/VoIP/macOS (sandbox)',
  Baidu: 'Baidu Cloud Push',
  GCM: 'Firebase Cloud Messaging (FCM)',
  MPNS: 'Microsoft Push Notification Service (MPNS)',
  WNS: 'Windows Push Notification Services (WNS)',
};

export const PUSH_SERVICES: PushService[] = ['ADM', 'APNS', 'Baidu', 'GCM', 'MPNS', 'WNS'];

const CERTIFICATE_FIELDS: CredentialField[] = [
  {
    key: 'principal',
    label: 'Certificate',
    description: 'PEM text that starts with "-----BEGIN CERTIFICATE-----".',
    isMultiline: true,
  },
  {
    key: 'credential',
    label: 'Private key',
    description: 'PEM text that starts with "-----BEGIN PRIVATE KEY-----".',
    isMultiline: true,
  },
];

export const AUTHENTICATION_METHODS: Record<PushService, AuthenticationMethod[]> = {
  ADM: [
    {
      id: 'client',
      label: 'Client ID and client secret',
      fields: [
        { key: 'principal', label: 'Client ID' },
        { key: 'credential', label: 'Client secret' },
      ],
    },
  ],
  APNS: [
    {
      id: 'token',
      label: 'Token',
      fields: [
        {
          key: 'credential',
          label: 'Signing key',
          description: 'The text of the .p8 file from your Apple developer account.',
          isMultiline: true,
        },
        { key: 'principal', label: 'Signing key ID' },
        { key: 'appleTeamId', label: 'Team ID' },
        { key: 'appleBundleId', label: 'Bundle ID' },
      ],
    },
    { id: 'certificate', label: 'Certificate', fields: CERTIFICATE_FIELDS },
  ],
  Baidu: [
    {
      id: 'client',
      label: 'API key and secret key',
      fields: [
        { key: 'principal', label: 'API key' },
        { key: 'credential', label: 'Secret key' },
      ],
    },
  ],
  GCM: [
    {
      id: 'token',
      label: 'Token',
      fields: [
        {
          key: 'credential',
          label: 'Service account JSON',
          description: 'The text of the private key file of your Firebase service account.',
          isMultiline: true,
        },
      ],
    },
    {
      id: 'key',
      label: 'Key',
      fields: [
        {
          key: 'credential',
          label: 'API key',
          description: 'A Firebase API key starts with "AIza" and has 39 characters.',
        },
      ],
    },
  ],
  MPNS: [{ id: 'certificate', label: 'Certificate', fields: CERTIFICATE_FIELDS }],
  WNS: [
    {
      id: 'client',
      label: 'Package SID and client secret',
      fields: [
        { key: 'principal', label: 'Package security identifier (SID)' },
        { key: 'credential', label: 'Client secret' },
      ],
    },
  ],
};

export function emptyCredentials(service: PushService): CredentialValues {
  return { methodId: AUTHENTICATION_METHODS[service][0]?.id ?? '', texts: {} };
}

export function authenticationMethod(
  service: PushService,
  methodId: string,
): AuthenticationMethod | undefined {
  return AUTHENTICATION_METHODS[service].find((method) => method.id === methodId);
}

/** The push service of an existing application, whose platform may be Apple's sandbox. */
export function pushServiceOf(platform: string): PushService | null {
  const service = platform === 'APNS_SANDBOX' ? 'APNS' : platform;
  return PUSH_SERVICES.find((candidate) => candidate === service) ?? null;
}

/** An error per empty field of the chosen method. */
export function validateCredentials(
  service: PushService,
  values: CredentialValues,
): Partial<Record<CredentialKey, string>> {
  const fields = authenticationMethod(service, values.methodId)?.fields ?? [];
  return Object.fromEntries(
    fields
      .filter(({ key }) => !values.texts[key]?.trim())
      .map(({ key, label }) => [key, `${label} is required.`]),
  );
}

/** Only the fields of the chosen method, so texts typed under another one are not sent. */
export function buildCredentials(
  service: PushService,
  values: CredentialValues,
): PlatformCredentials {
  const fields = authenticationMethod(service, values.methodId)?.fields ?? [];
  return Object.fromEntries(
    fields.map(({ key }) => [key, values.texts[key]?.trim() ?? '']),
  ) as unknown as PlatformCredentials;
}
