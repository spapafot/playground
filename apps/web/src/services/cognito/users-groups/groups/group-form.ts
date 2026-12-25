import { changesSince } from '../../changes-since';
import type { CognitoGroup, CreateGroupInput, UpdateGroupInput } from '../users-groups-types';

const MAX_GROUP_NAME_LENGTH = 128;
const MAX_DESCRIPTION_LENGTH = 2048;
/** Cognito's group name pattern: letters, marks, symbols, numbers and punctuation, no spaces. */
const GROUP_NAME_PATTERN = /^[\p{L}\p{M}\p{S}\p{N}\p{P}]+$/u;
const NON_NEGATIVE_INTEGER = /^\d+$/;

export const GROUP_NAME_CONSTRAINT =
  'Up to 128 characters. Use letters, numbers, symbols and punctuation, without spaces.';
export const PRECEDENCE_DESCRIPTION =
  'When a user belongs to more than one group, the group with the lowest precedence decides ' +
  "the IAM role in the user's tokens.";
export const PRECEDENCE_CONSTRAINT = 'A whole number, 0 or higher.';
export const ROLE_DESCRIPTION =
  'Users in this group get this role in the cognito:roles and cognito:preferred_role claims.';

export interface GroupForm {
  groupName: string;
  description: string;
  roleArn: string;
  precedence: string;
}

export type GroupErrors = Partial<Record<keyof GroupForm, string>>;

export const EMPTY_GROUP_FORM: GroupForm = {
  groupName: '',
  description: '',
  roleArn: '',
  precedence: '',
};

export function toGroupForm(group: CognitoGroup): GroupForm {
  return {
    groupName: group.groupName,
    description: group.description ?? '',
    roleArn: group.roleArn ?? '',
    precedence: group.precedence === null ? '' : String(group.precedence),
  };
}

function validateGroupName(groupName: string): string | undefined {
  if (groupName === '') return 'Enter a group name.';
  if (groupName.length > MAX_GROUP_NAME_LENGTH) {
    return `Group names can have up to ${MAX_GROUP_NAME_LENGTH} characters.`;
  }
  if (!GROUP_NAME_PATTERN.test(groupName)) {
    return 'Group names can contain letters, numbers, symbols and punctuation, but no spaces.';
  }
  return undefined;
}

function validateDescription(description: string): string | undefined {
  return description.length > MAX_DESCRIPTION_LENGTH
    ? `Descriptions can have up to ${MAX_DESCRIPTION_LENGTH} characters.`
    : undefined;
}

function validatePrecedence(precedence: string, isRequired: boolean): string | undefined {
  if (precedence === '') {
    return isRequired
      ? "Enter a precedence. The emulator can't remove a group's precedence."
      : undefined;
  }
  return NON_NEGATIVE_INTEGER.test(precedence) ? undefined : 'Enter a whole number, 0 or higher.';
}

export function validateCreateGroupForm(form: GroupForm): GroupErrors {
  return {
    groupName: validateGroupName(form.groupName.trim()),
    description: validateDescription(form.description),
    precedence: validatePrecedence(form.precedence.trim(), false),
  };
}

/** UpdateGroup keeps a precedence that is left out, so a group that has one must keep one. */
export function validateEditGroupForm(form: GroupForm, group: CognitoGroup): GroupErrors {
  return {
    description: validateDescription(form.description),
    precedence: validatePrecedence(form.precedence.trim(), group.precedence !== null),
  };
}

export function hasGroupErrors(errors: GroupErrors): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}

function toPrecedence(precedence: string): number | undefined {
  const trimmed = precedence.trim();
  return trimmed === '' ? undefined : Number(trimmed);
}

export function toCreateGroupInput(form: GroupForm): CreateGroupInput {
  const description = form.description.trim();
  const precedence = toPrecedence(form.precedence);
  return {
    groupName: form.groupName.trim(),
    ...(description ? { description } : {}),
    ...(form.roleArn ? { roleArn: form.roleArn } : {}),
    ...(precedence === undefined ? {} : { precedence }),
  };
}

function toUpdateGroupInput(form: GroupForm): UpdateGroupInput {
  const precedence = toPrecedence(form.precedence);
  return {
    description: form.description.trim(),
    ...(form.roleArn ? { roleArn: form.roleArn } : {}),
    ...(precedence === undefined ? {} : { precedence }),
  };
}

/** What the user changed since the form was opened with this group. */
export function toGroupChanges(group: CognitoGroup, form: GroupForm): UpdateGroupInput | undefined {
  return changesSince(toUpdateGroupInput(toGroupForm(group)), toUpdateGroupInput(form));
}
