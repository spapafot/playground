/**
 * The attributes ListUsers can filter by, as the "Property:" select of the users page offers
 * them. Text properties search by prefix; the two status properties search for an exact value.
 */
export const USER_FILTER_PROPERTIES = [
  'username',
  'email',
  'phone_number',
  'name',
  'given_name',
  'family_name',
  'preferred_username',
  'sub',
  'status',
  'cognito:user_status',
] as const;

export type UserFilterProperty = (typeof USER_FILTER_PROPERTIES)[number];

const PREFIX_OPERATOR = '^=';
const EXACT_OPERATOR = '=';

/** "enabled" -> "Enabled": the emulator matches the status case-sensitively. */
function normalizeStatus(value: string): string {
  const lower = value.toLowerCase();
  return `${lower.charAt(0).toUpperCase()}${lower.slice(1)}`;
}

/** "Force change password" -> "FORCE_CHANGE_PASSWORD", the UserStatus the filter expects. */
function normalizeUserStatus(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
}

function quote(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/**
 * Builds the ListUsers Filter string, for example `email ^= "ana"`. Returns undefined for an
 * empty search, because the emulator answers a parse error for an empty value.
 */
export function buildUserFilter(property: UserFilterProperty, value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  if (property === 'status') {
    return `status ${EXACT_OPERATOR} ${quote(normalizeStatus(trimmed))}`;
  }
  if (property === 'cognito:user_status') {
    return `cognito:user_status ${EXACT_OPERATOR} ${quote(normalizeUserStatus(trimmed))}`;
  }
  return `${property} ${PREFIX_OPERATOR} ${quote(trimmed)}`;
}
