import { toTagMap, type TagDraft } from '../../../utils/tags';
import { hasTagErrors, validateIamTags } from '../iam-tags';
import type { CreateUserInput } from '../iam-types';
import { chosenBoundaryArn, validateBoundaryChoice } from '../permissions-boundary/boundary-choice';

export type PermissionsOption = 'addUserToGroup' | 'attachPoliciesDirectly';

export const STEP_INDEX = { details: 0, permissions: 1, review: 2 } as const;
export const STEP_TITLES = ['Specify user details', 'Set permissions', 'Review and create'];

const MAX_USER_NAME_LENGTH = 64;
const USER_NAME_PATTERN = /^[\w+=,.@-]+$/;

export interface UserWizardValues {
  userName: string;
  permissionsOption: PermissionsOption;
  groupNames: string[];
  policyArns: string[];
  usesBoundary: boolean;
  boundaryArn: string | null;
  tags: TagDraft[];
}

export interface UserDetailsErrors {
  userName?: string;
}

export function createDefaultValues(): UserWizardValues {
  return {
    userName: '',
    permissionsOption: 'addUserToGroup',
    groupNames: [],
    policyArns: [],
    usesBoundary: false,
    boundaryArn: null,
    tags: [],
  };
}

export function validateUserDetails(values: UserWizardValues): UserDetailsErrors {
  const userName = values.userName.trim();
  if (!userName) return { userName: 'Enter a user name.' };
  if (userName.length > MAX_USER_NAME_LENGTH) {
    return { userName: `The user name can have up to ${MAX_USER_NAME_LENGTH} characters.` };
  }
  if (!USER_NAME_PATTERN.test(userName)) {
    return { userName: 'Valid characters: A-Z, a-z, 0-9, and + = , . @ _ - (hyphen)' };
  }
  return {};
}

export function isStepValid(stepIndex: number, values: UserWizardValues): boolean {
  if (stepIndex === STEP_INDEX.details) {
    return Object.keys(validateUserDetails(values)).length === 0;
  }
  if (stepIndex === STEP_INDEX.permissions) return validateBoundaryChoice(values) === undefined;
  if (stepIndex === STEP_INDEX.review) return !hasTagErrors(validateIamTags(values.tags));
  return true;
}

/** Only the choices of the selected permissions option are sent. */
export function buildCreateUserInput(values: UserWizardValues): CreateUserInput {
  const tags = toTagMap(values.tags);
  const groupNames = values.permissionsOption === 'addUserToGroup' ? values.groupNames : [];
  const policyArns = values.permissionsOption === 'attachPoliciesDirectly' ? values.policyArns : [];
  return {
    userName: values.userName.trim(),
    tags: Object.keys(tags).length > 0 ? tags : undefined,
    groupNames: groupNames.length > 0 ? groupNames : undefined,
    policyArns: policyArns.length > 0 ? policyArns : undefined,
    permissionsBoundaryArn: chosenBoundaryArn(values),
  };
}
