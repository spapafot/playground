import type { SmsConfiguration, SmsSendingService, UserPoolDetail } from '../../cognito-types';
import { errorsOfChanges } from '../../errors-of-changes';
import { REGION_OPTION } from '../authentication-format';
import type { SmsSettings } from '../authentication-types';

export type RoleChoice = 'new' | 'existing';

/** What the form holds. Text of a setting that the pool does not have is empty. */
export interface SmsFormState {
  sendingService: SmsSendingService;
  roleChoice: RoleChoice;
  roleName: string;
  roleArn: string;
  externalId: string;
  snsRegion: string;
  originationIdentity: string;
  configurationSet: string;
  indiaEntityId: string;
  indiaTemplateId: string;
}

export type SmsFormErrors = Partial<Record<keyof SmsFormState, string>>;

const ROLE_NAME_PATTERN = /^[\w+=,.@-]{1,64}$/;
const ROLE_NAME_INVALID_CHARACTERS = /[^\w+=,.@-]/g;
const MAX_ROLE_NAME_LENGTH = 64;
const ROLE_NAME_SUFFIX = '-SMS-Role';
const EXTERNAL_ID_PATTERN = /^[\w+=,.@:/-]{2,1224}$/;
const PHONE_NUMBER_PATTERN = /^\+?\d{3,15}$/;
const MESSAGING_ARN_PATTERN = /^arn:aws[\w-]*:sms-voice:[\w-]+:\d{12}:[\w/-]+$/;
const CONFIGURATION_SET_PATTERN = /^[\w-]{1,64}$/;
const INDIA_ID_PATTERN = /^[!-~]{1,50}$/;

/** "<pool name>-SMS-Role", with the characters IAM refuses in a role name replaced. */
export function defaultSmsRoleName(poolName: string): string {
  const base = poolName
    .replace(ROLE_NAME_INVALID_CHARACTERS, '-')
    .slice(0, MAX_ROLE_NAME_LENGTH - ROLE_NAME_SUFFIX.length);
  return `${base}${ROLE_NAME_SUFFIX}`;
}

export function toSmsFormState(pool: UserPoolDetail): SmsFormState {
  const current = pool.smsConfiguration;
  return {
    sendingService: current?.sendingService ?? 'SNS',
    roleChoice: current ? 'existing' : 'new',
    roleName: defaultSmsRoleName(pool.name),
    roleArn: current?.roleArn ?? '',
    externalId: current ? (current.externalId ?? '') : crypto.randomUUID(),
    snsRegion: current?.snsRegion ?? REGION_OPTION.value,
    originationIdentity: current?.originationIdentity ?? '',
    configurationSet: current?.configurationSet ?? '',
    indiaEntityId: current?.indiaEntityId ?? '',
    indiaTemplateId: current?.indiaTemplateId ?? '',
  };
}

function patternError(value: string, pattern: RegExp, message: string): string | undefined {
  const text = value.trim();
  return text === '' || pattern.test(text) ? undefined : message;
}

function roleErrors(state: SmsFormState, isExternalIdOptional: boolean): SmsFormErrors {
  // A role from elsewhere can work without an external ID. A role made here trusts Cognito with one
  const isMissingByChoice =
    isExternalIdOptional && state.roleChoice === 'existing' && state.externalId.trim() === '';
  return {
    roleName:
      state.roleChoice === 'new' && !ROLE_NAME_PATTERN.test(state.roleName.trim())
        ? 'Up to 64 letters, numbers and the characters + = , . @ - _.'
        : undefined,
    roleArn: state.roleChoice === 'existing' && !state.roleArn ? 'Choose an IAM role.' : undefined,
    externalId:
      isMissingByChoice || EXTERNAL_ID_PATTERN.test(state.externalId.trim())
        ? undefined
        : 'Enter 2 to 1224 letters, numbers and the characters + = , . @ : / - _.',
  };
}

function messagingErrors(state: SmsFormState): SmsFormErrors {
  if (state.sendingService !== 'EUMS_SMS') return {};
  const identity = state.originationIdentity.trim();
  return {
    originationIdentity:
      PHONE_NUMBER_PATTERN.test(identity) || MESSAGING_ARN_PATTERN.test(identity) || !identity
        ? undefined
        : 'Enter a phone number, such as +12065550100, or the ARN of a phone number, sender ID or phone pool.',
    configurationSet: patternError(
      state.configurationSet,
      CONFIGURATION_SET_PATTERN,
      'Up to 64 letters, numbers, hyphens and underscores.',
    ),
    indiaEntityId: patternError(
      state.indiaEntityId,
      INDIA_ID_PATTERN,
      'Up to 50 characters without spaces.',
    ),
    indiaTemplateId: patternError(
      state.indiaTemplateId,
      INDIA_ID_PATTERN,
      'Up to 50 characters without spaces.',
    ),
  };
}

/** `current` is the configuration that the form was opened with, null for none. */
export function validateSmsForm(
  state: SmsFormState,
  opened: SmsFormState,
  current: SmsConfiguration | null,
): SmsFormErrors {
  const errors: SmsFormErrors = {
    ...roleErrors(state, current !== null && current.externalId === null),
    ...messagingErrors(state),
  };
  const keepsRole = current !== null && state.roleChoice === 'existing';
  return keepsRole ? errorsOfChanges(errors, opened, state) : errors;
}

/** The settings of the chosen service. Those of the other one are left out. */
export function toSmsSettings(state: SmsFormState): Partial<SmsSettings> {
  const externalId = state.externalId.trim();
  return {
    sendingService: state.sendingService,
    role:
      state.roleChoice === 'new'
        ? { type: 'new', name: state.roleName.trim() }
        : { type: 'existing', arn: state.roleArn },
    ...(externalId ? { externalId } : {}),
    ...(state.sendingService === 'SNS'
      ? { snsRegion: state.snsRegion }
      : {
          originationIdentity: state.originationIdentity.trim() || null,
          configurationSet: state.configurationSet.trim() || null,
          indiaEntityId: state.indiaEntityId.trim() || null,
          indiaTemplateId: state.indiaTemplateId.trim() || null,
        }),
  };
}
