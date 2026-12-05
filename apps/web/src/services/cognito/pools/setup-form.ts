import { validateName } from './pool-names';
import type {
  ApplicationType,
  SetUpApplicationInput,
  SignInIdentifier,
  StandardAttribute,
} from './pools-types';

export interface SetupFormState {
  applicationType: ApplicationType;
  applicationName: string;
  signInIdentifiers: SignInIdentifier[];
  selfRegistration: boolean;
  requiredAttributes: StandardAttribute[];
  returnUrl: string;
}

export type SetupFormErrors = Partial<
  Record<'applicationName' | 'signInIdentifiers' | 'requiredAttributes' | 'returnUrl', string>
>;

/** The console fills the field with the scheme; leaving it so means "no return URL". */
export const DEFAULT_RETURN_URL = 'https://';
const MAX_RETURN_URL_LENGTH = 1024;
const SUFFIX_LENGTH = 6;
const SUFFIX_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const URL_WITH_SCHEME = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\/(\S+)$/;
/** The hosts Cognito allows plain http for, with an optional port and path. */
const HTTP_LOOPBACK = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?([/?].*)?$/;

const NAME_PREFIXES: Record<ApplicationType, string> = {
  'traditional-web': 'My web app',
  spa: 'My SPA app',
  mobile: 'My mobile app',
  'machine-to-machine': 'My M2M app',
};

export function randomNameSuffix(): string {
  return Array.from(
    { length: SUFFIX_LENGTH },
    () => SUFFIX_ALPHABET[Math.floor(Math.random() * SUFFIX_ALPHABET.length)],
  ).join('');
}

export function defaultApplicationName(type: ApplicationType, suffix: string): string {
  return `${NAME_PREFIXES[type]} - ${suffix}`;
}

export function createInitialSetupForm(suffix: string): SetupFormState {
  return {
    applicationType: 'traditional-web',
    applicationName: defaultApplicationName('traditional-web', suffix),
    signInIdentifiers: [],
    selfRegistration: true,
    requiredAttributes: [],
    returnUrl: DEFAULT_RETURN_URL,
  };
}

/** The default name follows the type ("My SPA app - ..."); a name the user typed stays. */
export function changeApplicationType(
  form: SetupFormState,
  applicationType: ApplicationType,
  suffix: string,
): SetupFormState {
  const hasDefaultName =
    form.applicationName === defaultApplicationName(form.applicationType, suffix);
  return {
    ...form,
    applicationType,
    applicationName: hasDefaultName
      ? defaultApplicationName(applicationType, suffix)
      : form.applicationName,
  };
}

export function isMachineToMachine(form: Pick<SetupFormState, 'applicationType'>): boolean {
  return form.applicationType === 'machine-to-machine';
}

function hasReturnUrl(returnUrl: string): boolean {
  const trimmed = returnUrl.trim();
  return trimmed !== '' && trimmed !== DEFAULT_RETURN_URL;
}

/** The console's rules from the field's constraint text; null when the URL is valid or empty. */
export function validateReturnUrl(returnUrl: string): string | null {
  if (!hasReturnUrl(returnUrl)) return null;
  const url = returnUrl.trim();
  if (url.length > MAX_RETURN_URL_LENGTH) {
    return 'The length of the return URL must be between 1 and 1024 characters.';
  }
  if (url.includes('#')) return 'Must not contain a fragment.';
  const match = URL_WITH_SCHEME.exec(url);
  if (!match) return 'Enter a URL such as https://example.com/callback.';
  const [, scheme = '', rest = ''] = match;
  if (scheme.toLowerCase() === 'http' && !HTTP_LOOPBACK.test(rest)) {
    return 'Amazon Cognito requires HTTPS over HTTP except for http://localhost, http://127.0.0.1, or http://[::1] for testing purposes only.';
  }
  return null;
}

function validateSignIn(form: SetupFormState): SetupFormErrors {
  if (form.signInIdentifiers.length === 0) {
    return { signInIdentifiers: 'Choose at least one sign-in identifier.' };
  }
  const usernameAlone = form.signInIdentifiers.every((identifier) => identifier === 'username');
  const requiresContact =
    form.requiredAttributes.includes('email') || form.requiredAttributes.includes('phone_number');
  if (usernameAlone && !requiresContact) {
    return {
      requiredAttributes:
        'With username alone, you must set email address or phone number as a required attribute.',
    };
  }
  return {};
}

/** Machine-to-machine apps have no users, so only their name is checked. */
export function validateSetupForm(form: SetupFormState): SetupFormErrors {
  const errors: SetupFormErrors = {};
  const nameError = validateName(form.applicationName);
  if (nameError) errors.applicationName = nameError;
  if (isMachineToMachine(form)) return errors;
  const returnUrlError = validateReturnUrl(form.returnUrl);
  if (returnUrlError) errors.returnUrl = returnUrlError;
  return { ...errors, ...validateSignIn(form) };
}

export function toSetupInput(form: SetupFormState): SetUpApplicationInput {
  const common = { applicationType: form.applicationType, applicationName: form.applicationName };
  if (isMachineToMachine(form)) {
    return { ...common, signInIdentifiers: [], selfRegistration: false, requiredAttributes: [] };
  }
  return {
    ...common,
    signInIdentifiers: form.signInIdentifiers,
    selfRegistration: form.selfRegistration,
    requiredAttributes: form.requiredAttributes,
    ...(hasReturnUrl(form.returnUrl) ? { returnUrl: form.returnUrl.trim() } : {}),
  };
}
