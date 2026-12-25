import type { ApiError } from '../../../api/client';
import type { RoleChoice, RoleOption } from './identity-pool-types';

const MAX_ROLE_NAME_LENGTH = 64;
const ROLE_NAME_PATTERN = /^[\w+=,.@-]+$/;

export interface RoleValues {
  mode: RoleChoice['mode'];
  /** Of the default role to create. */
  roleName: string;
  /** Of the role that exists. */
  roleArn: string;
}

export interface RoleValueErrors {
  roleName?: string;
  roleArn?: string;
}

export const NEW_DEFAULT_ROLE: RoleValues = { mode: 'new', roleName: '', roleArn: '' };

export function validateRole(values: RoleValues): RoleValueErrors {
  if (values.mode === 'existing') return values.roleArn ? {} : { roleArn: 'Choose an IAM role' };
  const roleName = values.roleName.trim();
  if (!roleName) return { roleName: 'Role name is required' };
  if (roleName.length > MAX_ROLE_NAME_LENGTH || !ROLE_NAME_PATTERN.test(roleName)) {
    return {
      roleName: `Use up to ${MAX_ROLE_NAME_LENGTH} letters, numbers and +=,.@-_ characters.`,
    };
  }
  return {};
}

/** IAM's refusal of a new role whose name is taken. */
export function isRoleNameTaken(error: ApiError | null): boolean {
  return error?.code.startsWith('EntityAlreadyExists') ?? false;
}

/** The refusal for the field with the name. IAM's text holds the name, so another one is fine. */
export function takenRoleNameError(error: ApiError | null, roleName: string): string | undefined {
  const name = roleName.trim();
  if (!error || !isRoleNameTaken(error) || !error.message.split(' ').includes(name))
    return undefined;
  return `A role with the name ${name} exists already. Enter another name.`;
}

export function isRoleValid(values: RoleValues): boolean {
  return Object.keys(validateRole(values)).length === 0;
}

export function toRoleChoice(values: RoleValues): RoleChoice {
  return values.mode === 'existing'
    ? { mode: 'existing', roleArn: values.roleArn }
    : { mode: 'new', roleName: values.roleName.trim() };
}

/** "service-role/name" becomes "name": a role's path is no part of its name. */
export function roleNameOf(roleArn: string): string {
  return roleArn.slice(roleArn.lastIndexOf('/') + 1);
}

export function canCognitoAcquire(role: RoleOption): boolean {
  return role.trustedEntities.some((entity) => entity.toLowerCase().includes('cognito'));
}
