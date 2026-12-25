import {
  durationToSeconds,
  type DurationValue,
  parseWholeNumber,
  SECONDS_PER_UNIT,
  secondsToDuration,
  type TimeUnit,
} from '../../../../utils/duration';
import type {
  AppClientDetail,
  AppClientSettings,
  ExplicitAuthFlow,
  TokenValidity,
} from '../applications-types';
import { AUTH_FLOW_OPTIONS } from './app-client-options';

/** The token and session settings the create page and the information edit page share. */
export interface ClientSettingsFormState {
  /** ExplicitAuthFlow, or an older flow that the client has already. */
  explicitAuthFlows: string[];
  refreshToken: DurationValue;
  accessToken: DurationValue;
  idToken: DurationValue;
  authSessionMinutes: string;
  enableTokenRevocation: boolean;
  preventUserExistenceErrors: boolean;
}

export type ValidityField = 'refreshToken' | 'accessToken' | 'idToken';
export type ClientSettingsErrors = Partial<
  Record<ValidityField | 'authSessionMinutes' | 'explicitAuthFlows', string>
>;

export const TOKEN_UNITS: readonly TimeUnit[] = ['minutes', 'hours', 'days'];

const SECONDS_PER_MINUTE = SECONDS_PER_UNIT.minutes;
const SECONDS_PER_DAY = SECONDS_PER_UNIT.days;
const MAX_REFRESH_TOKEN_DAYS = 3650;
const MIN_REFRESH_TOKEN_MINUTES = 60;
const MIN_TOKEN_MINUTES = 5;
export const MIN_AUTH_SESSION_MINUTES = 3;
export const MAX_AUTH_SESSION_MINUTES = 15;

interface ValidityRange {
  minSeconds: number;
  maxSeconds: number;
  constraint: string;
}

/** Cognito's limits for each token. */
export const VALIDITY_RANGES: Record<ValidityField, ValidityRange> = {
  refreshToken: {
    minSeconds: MIN_REFRESH_TOKEN_MINUTES * SECONDS_PER_MINUTE,
    maxSeconds: MAX_REFRESH_TOKEN_DAYS * SECONDS_PER_DAY,
    constraint: 'Between 60 minutes and 3650 days.',
  },
  accessToken: {
    minSeconds: MIN_TOKEN_MINUTES * SECONDS_PER_MINUTE,
    maxSeconds: SECONDS_PER_DAY,
    constraint: 'Between 5 minutes and 1 day.',
  },
  idToken: {
    minSeconds: MIN_TOKEN_MINUTES * SECONDS_PER_MINUTE,
    maxSeconds: SECONDS_PER_DAY,
    constraint: 'Between 5 minutes and 1 day.',
  },
};

export const AUTH_SESSION_CONSTRAINT = 'Between 3 and 15 minutes.';

const KNOWN_AUTH_FLOWS: readonly string[] = AUTH_FLOW_OPTIONS.map((option) => option.value);
const AUTH_FLOW_PREFIX = 'ALLOW_';

/** The flows of a client that a new one does not offer, such as ADMIN_NO_SRP_AUTH. */
export function otherAuthFlows(flows: readonly string[]): string[] {
  return flows.filter((flow) => !KNOWN_AUTH_FLOWS.includes(flow));
}

/** Keeps the client's own unit; only seconds, which the form does not offer, are converted. */
function toDuration(validity: TokenValidity): DurationValue {
  if (TOKEN_UNITS.includes(validity.unit)) {
    return { amount: String(validity.value), unit: validity.unit };
  }
  return secondsToDuration(validity.value * SECONDS_PER_UNIT[validity.unit], TOKEN_UNITS);
}

export function clientSettingsFromDetail(appClient: AppClientDetail): ClientSettingsFormState {
  return {
    explicitAuthFlows: appClient.explicitAuthFlows,
    refreshToken: toDuration(appClient.tokenValidity.refreshToken),
    accessToken: toDuration(appClient.tokenValidity.accessToken),
    idToken: toDuration(appClient.tokenValidity.idToken),
    authSessionMinutes: String(appClient.authSessionValidityMinutes),
    enableTokenRevocation: appClient.enableTokenRevocation,
    preventUserExistenceErrors: appClient.preventUserExistenceErrors,
  };
}

/** The console's defaults for a new app client. */
export function defaultClientSettings(
  explicitAuthFlows: ExplicitAuthFlow[],
): ClientSettingsFormState {
  return {
    explicitAuthFlows,
    refreshToken: { amount: '30', unit: 'days' },
    accessToken: { amount: '60', unit: 'minutes' },
    idToken: { amount: '60', unit: 'minutes' },
    authSessionMinutes: String(MIN_AUTH_SESSION_MINUTES),
    enableTokenRevocation: true,
    preventUserExistenceErrors: true,
  };
}

function validateValidity(duration: DurationValue, range: ValidityRange): string | undefined {
  const seconds = durationToSeconds(duration);
  if (seconds === null) return 'Enter a whole number.';
  if (seconds < range.minSeconds || seconds > range.maxSeconds) return range.constraint;
  return undefined;
}

/** Cognito refuses a mix of the two generations of flows. */
function validateAuthFlows(flows: readonly string[]): string | undefined {
  const olderFlows = flows.filter((flow) => !flow.startsWith(AUTH_FLOW_PREFIX));
  if (olderFlows.length === 0 || olderFlows.length === flows.length) return undefined;
  return `Older flows can't be combined with the others. Clear ${olderFlows.join(', ')} first.`;
}

export function validateClientSettings(state: ClientSettingsFormState): ClientSettingsErrors {
  const errors: ClientSettingsErrors = {};
  const flowsError = validateAuthFlows(state.explicitAuthFlows);
  if (flowsError) errors.explicitAuthFlows = flowsError;
  for (const field of ['refreshToken', 'accessToken', 'idToken'] as const) {
    const error = validateValidity(state[field], VALIDITY_RANGES[field]);
    if (error) errors[field] = error;
  }
  const minutes = parseWholeNumber(state.authSessionMinutes);
  if (
    minutes === null ||
    minutes < MIN_AUTH_SESSION_MINUTES ||
    minutes > MAX_AUTH_SESSION_MINUTES
  ) {
    errors.authSessionMinutes = AUTH_SESSION_CONSTRAINT;
  }
  return errors;
}

export function hasErrors(errors: object): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}

function toValidity(duration: DurationValue): TokenValidity {
  return { value: parseWholeNumber(duration.amount) ?? 0, unit: duration.unit };
}

/** Call only after validateClientSettings found nothing. */
export function toClientSettings(state: ClientSettingsFormState): AppClientSettings {
  return {
    explicitAuthFlows: state.explicitAuthFlows,
    tokenValidity: {
      refreshToken: toValidity(state.refreshToken),
      accessToken: toValidity(state.accessToken),
      idToken: toValidity(state.idToken),
    },
    authSessionValidityMinutes: parseWholeNumber(state.authSessionMinutes) ?? 0,
    enableTokenRevocation: state.enableTokenRevocation,
    preventUserExistenceErrors: state.preventUserExistenceErrors,
  };
}
