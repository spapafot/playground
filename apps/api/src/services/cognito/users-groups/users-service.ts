import {
  AdminConfirmSignUpCommand,
  AdminCreateUserCommand,
  type AdminCreateUserCommandInput,
  AdminDeleteUserAttributesCommand,
  AdminDeleteUserCommand,
  AdminDisableUserCommand,
  AdminEnableUserCommand,
  AdminGetUserCommand,
  type AdminGetUserCommandOutput,
  AdminForgetDeviceCommand,
  AdminListDevicesCommand,
  AdminListUserSessionsCommand,
  AdminResetUserPasswordCommand,
  AdminRevokeUserSessionCommand,
  AdminSetUserPasswordCommand,
  AdminUpdateUserAttributesCommand,
  AdminUpdateDeviceStatusCommand,
  AdminUserGlobalSignOutCommand,
  type AttributeType,
  type CognitoIdentityProviderClient,
  type DeviceType,
  paginateListUsers,
  type UserType,
} from '@aws-sdk/client-cognito-identity-provider';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { withReportedRollback } from '../../shared/reported-rollback.js';
import { buildUserFilter, type UserFilterProperty } from './user-filter.js';

/** ListUsers and AdminListDevices take at most 60 per page. */
const PAGE_SIZE = 60;
const TRUE_VALUE = 'true';
const DEVICE_NAME_ATTRIBUTE = 'device_name';
const DEVICE_REMEMBERED_ATTRIBUTE = 'dev:device_remembered_status';
const REMEMBERED = 'remembered';
const NOT_REMEMBERED = 'not_remembered';
/** email_verified and phone_number_verified, which Cognito resets when the value changes. */
const VERIFIED_SUFFIX = '_verified';

export interface UserAttribute {
  name: string;
  value: string;
}

export interface CognitoUser {
  userName: string;
  /** The user ID; equal to the user name in pools that sign in with email or phone number. */
  sub: string | null;
  email: string | null;
  /** Null when the user has no email_verified attribute. */
  emailVerified: boolean | null;
  phoneNumber: string | null;
  phoneNumberVerified: boolean | null;
  /** UNCONFIRMED, CONFIRMED, FORCE_CHANGE_PASSWORD, RESET_REQUIRED, EXTERNAL_PROVIDER, ... */
  userStatus: string;
  enabled: boolean;
  createdDate: string | null;
  lastModifiedDate: string | null;
  /** Every attribute, sub included, sorted by name. */
  attributes: UserAttribute[];
}

/** One active sign-in. Cognito lists them only while the user pool tracks sessions. */
export interface UserSession {
  sessionId: string;
  /** SSO: the browser session of managed login. TOKEN: the tokens that an app client got. */
  type: 'SSO' | 'TOKEN';
  /** The emulator names none for an SSO session. */
  clientId: string | null;
  createdDate: string | null;
  lastActiveDate: string | null;
}

export interface UserDevice {
  deviceKey: string;
  deviceName: string | null;
  /** A device that is only tracked still has to answer MFA. */
  isRemembered: boolean;
  createdDate: string | null;
  lastModifiedDate: string | null;
  lastAuthenticatedDate: string | null;
  attributes: UserAttribute[];
}

export interface CreateUserInput {
  userName: string;
  email?: string;
  emailVerified?: boolean;
  phoneNumber?: string;
  phoneNumberVerified?: boolean;
  /** "EMAIL" sends the invitation by email; "NONE" suppresses it. */
  invitation: 'NONE' | 'EMAIL';
  /** Cognito generates one when it is left out. */
  temporaryPassword?: string;
}

export interface UserFilter {
  property: UserFilterProperty;
  value: string;
}

function isoDate(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

function toAttributes(attributes: AttributeType[] | undefined): UserAttribute[] {
  return (attributes ?? [])
    .map((attribute) => ({ name: attribute.Name ?? '', value: attribute.Value ?? '' }))
    .sort((first, second) => first.name.localeCompare(second.name));
}

function attributeValue(attributes: UserAttribute[], name: string): string | null {
  return attributes.find((attribute) => attribute.name === name)?.value ?? null;
}

function booleanAttribute(attributes: UserAttribute[], name: string): boolean | null {
  const value = attributeValue(attributes, name);
  return value === null ? null : value === TRUE_VALUE;
}

interface UserFields {
  userName: string | undefined;
  attributes: AttributeType[] | undefined;
  userStatus: string | undefined;
  enabled: boolean | undefined;
  createdDate: Date | undefined;
  lastModifiedDate: Date | undefined;
}

function toCognitoUser(fields: UserFields): CognitoUser {
  const attributes = toAttributes(fields.attributes);
  return {
    userName: fields.userName ?? '',
    sub: attributeValue(attributes, 'sub'),
    email: attributeValue(attributes, 'email'),
    emailVerified: booleanAttribute(attributes, 'email_verified'),
    phoneNumber: attributeValue(attributes, 'phone_number'),
    phoneNumberVerified: booleanAttribute(attributes, 'phone_number_verified'),
    userStatus: fields.userStatus ?? 'UNKNOWN',
    enabled: fields.enabled ?? true,
    createdDate: isoDate(fields.createdDate),
    lastModifiedDate: isoDate(fields.lastModifiedDate),
    attributes,
  };
}

/** ListUsers, AdminCreateUser and ListUsersInGroup return this shape. */
export function toUserDto(user: UserType): CognitoUser {
  return toCognitoUser({
    userName: user.Username,
    attributes: user.Attributes,
    userStatus: user.UserStatus,
    enabled: user.Enabled,
    createdDate: user.UserCreateDate,
    lastModifiedDate: user.UserLastModifiedDate,
  });
}

/** AdminGetUser names the attributes UserAttributes instead. */
export function toUserDetailDto(user: AdminGetUserCommandOutput): CognitoUser {
  return toCognitoUser({
    userName: user.Username,
    attributes: user.UserAttributes,
    userStatus: user.UserStatus,
    enabled: user.Enabled,
    createdDate: user.UserCreateDate,
    lastModifiedDate: user.UserLastModifiedDate,
  });
}

export function toDeviceDto(device: DeviceType): UserDevice {
  const attributes = toAttributes(device.DeviceAttributes);
  return {
    deviceKey: device.DeviceKey ?? '',
    deviceName: attributeValue(attributes, DEVICE_NAME_ATTRIBUTE),
    isRemembered: attributeValue(attributes, DEVICE_REMEMBERED_ATTRIBUTE) === REMEMBERED,
    createdDate: isoDate(device.DeviceCreateDate),
    lastModifiedDate: isoDate(device.DeviceLastModifiedDate),
    lastAuthenticatedDate: isoDate(device.DeviceLastAuthenticatedDate),
    attributes,
  };
}

export async function listUsers(
  client: CognitoIdentityProviderClient,
  poolId: string,
  filter?: UserFilter,
): Promise<CognitoUser[]> {
  const filterExpression = filter ? buildUserFilter(filter.property, filter.value) : undefined;
  const users: CognitoUser[] = [];
  const pages = paginateListUsers(
    { client, pageSize: PAGE_SIZE },
    { UserPoolId: poolId, Limit: PAGE_SIZE, Filter: filterExpression },
  );
  for await (const page of pages) {
    users.push(...(page.Users ?? []).map(toUserDto));
  }
  return users;
}

export async function getUser(
  client: CognitoIdentityProviderClient,
  poolId: string,
  userName: string,
): Promise<CognitoUser> {
  const output = await client.send(
    new AdminGetUserCommand({ UserPoolId: poolId, Username: userName }),
  );
  return toUserDetailDto(output);
}

function createUserAttributes(input: CreateUserInput): AttributeType[] {
  const attributes: AttributeType[] = [];
  if (input.email) {
    attributes.push({ Name: 'email', Value: input.email });
    if (input.emailVerified) attributes.push({ Name: 'email_verified', Value: TRUE_VALUE });
  }
  if (input.phoneNumber) {
    attributes.push({ Name: 'phone_number', Value: input.phoneNumber });
    if (input.phoneNumberVerified) {
      attributes.push({ Name: 'phone_number_verified', Value: TRUE_VALUE });
    }
  }
  return attributes;
}

export function toCreateUserCommandInput(
  poolId: string,
  input: CreateUserInput,
): AdminCreateUserCommandInput {
  const attributes = createUserAttributes(input);
  return {
    UserPoolId: poolId,
    Username: input.userName,
    UserAttributes: attributes.length > 0 ? attributes : undefined,
    TemporaryPassword: input.temporaryPassword || undefined,
    ...(input.invitation === 'EMAIL'
      ? { DesiredDeliveryMediums: ['EMAIL'] }
      : { MessageAction: 'SUPPRESS' }),
  };
}

export async function createUser(
  client: CognitoIdentityProviderClient,
  poolId: string,
  input: CreateUserInput,
): Promise<CognitoUser> {
  const { User } = await client.send(
    new AdminCreateUserCommand(toCreateUserCommandInput(poolId, input)),
  );
  if (!User) throw new Error(`AdminCreateUser returned no user for ${input.userName}.`);
  return toUserDto(User);
}

export async function deleteUser(
  client: CognitoIdentityProviderClient,
  poolId: string,
  userName: string,
): Promise<void> {
  await client.send(new AdminDeleteUserCommand({ UserPoolId: poolId, Username: userName }));
}

async function writeUserAttributes(
  client: CognitoIdentityProviderClient,
  poolId: string,
  userName: string,
  attributes: UserAttribute[],
): Promise<void> {
  if (attributes.length === 0) return;
  await client.send(
    new AdminUpdateUserAttributesCommand({
      UserPoolId: poolId,
      Username: userName,
      UserAttributes: attributes.map(({ name, value }) => ({ Name: name, Value: value })),
    }),
  );
}

async function deleteUserAttributes(
  client: CognitoIdentityProviderClient,
  poolId: string,
  userName: string,
  names: string[],
): Promise<void> {
  if (names.length === 0) return;
  await client.send(
    new AdminDeleteUserAttributesCommand({
      UserPoolId: poolId,
      Username: userName,
      UserAttributeNames: names,
    }),
  );
}

/** Whether a contact is verified says something only about the value that it was said of. */
const CONTACT_ATTRIBUTES = ['email', 'phone_number'];

function assertLoadedContacts(
  changedNames: string[],
  loaded: UserAttribute[],
  current: UserAttribute[],
): void {
  for (const name of CONTACT_ATTRIBUTES) {
    const pair = [name, `${name}${VERIFIED_SUFFIX}`];
    if (!pair.some((part) => changedNames.includes(part))) continue;
    const valuesIn = (attributes: UserAttribute[]) =>
      pair.map((part) => attributes.find((attribute) => attribute.name === part)?.value ?? null);
    assertLoadedState(`The ${name} attribute`, valuesIn(loaded), valuesIn(current));
  }
}

/** The values that these attributes had, and whether an email or phone number was verified. */
function previousAttributes(before: UserAttribute[], changedNames: string[]): UserAttribute[] {
  const names = new Set(changedNames.flatMap((name) => [name, `${name}${VERIFIED_SUFFIX}`]));
  return before.filter(({ name }) => names.has(name));
}

/**
 * Writes the changed attributes, then removes the deleted ones; either list may be empty. When the
 * removal fails, the changed ones get their old values back, so a failed save changes nothing.
 * `loaded` are the contacts that the form was opened with. An email address or phone number that
 * changed elsewhere since then is refused, so it does not become verified by mistake.
 */
export async function updateUserAttributes(
  client: CognitoIdentityProviderClient,
  poolId: string,
  userName: string,
  changes: { attributes: UserAttribute[]; removedAttributeNames: string[] },
  loaded?: UserAttribute[],
): Promise<void> {
  const { attributes, removedAttributeNames } = changes;
  const changedNames = attributes.map(({ name }) => name);
  if (loaded) {
    const { attributes: current } = await getUser(client, poolId, userName);
    assertLoadedContacts([...changedNames, ...removedAttributeNames], loaded, current);
  }
  if (attributes.length === 0 || removedAttributeNames.length === 0) {
    await writeUserAttributes(client, poolId, userName, attributes);
    await deleteUserAttributes(client, poolId, userName, removedAttributeNames);
    return;
  }
  const before = (await getUser(client, poolId, userName)).attributes;
  await withReportedRollback(
    `These attributes keep their new values: ${changedNames.join(', ')}.`,
    async (onFailure) => {
      await writeUserAttributes(client, poolId, userName, attributes);
      onFailure(async () => {
        const previous = previousAttributes(before, changedNames);
        const addedNames = changedNames.filter((name) => !before.some((old) => old.name === name));
        await writeUserAttributes(client, poolId, userName, previous);
        await deleteUserAttributes(client, poolId, userName, addedNames);
      });
      await deleteUserAttributes(client, poolId, userName, removedAttributeNames);
    },
  );
}

export async function setUserEnabled(
  client: CognitoIdentityProviderClient,
  poolId: string,
  userName: string,
  enabled: boolean,
): Promise<void> {
  const input = { UserPoolId: poolId, Username: userName };
  await client.send(
    enabled ? new AdminEnableUserCommand(input) : new AdminDisableUserCommand(input),
  );
}

export async function resetUserPassword(
  client: CognitoIdentityProviderClient,
  poolId: string,
  userName: string,
): Promise<void> {
  await client.send(new AdminResetUserPasswordCommand({ UserPoolId: poolId, Username: userName }));
}

export async function confirmUser(
  client: CognitoIdentityProviderClient,
  poolId: string,
  userName: string,
): Promise<void> {
  await client.send(new AdminConfirmSignUpCommand({ UserPoolId: poolId, Username: userName }));
}

export async function signOutUser(
  client: CognitoIdentityProviderClient,
  poolId: string,
  userName: string,
): Promise<void> {
  await client.send(new AdminUserGlobalSignOutCommand({ UserPoolId: poolId, Username: userName }));
}

export async function setUserPassword(
  client: CognitoIdentityProviderClient,
  poolId: string,
  userName: string,
  input: { password: string; permanent: boolean },
): Promise<void> {
  await client.send(
    new AdminSetUserPasswordCommand({
      UserPoolId: poolId,
      Username: userName,
      Password: input.password,
      Permanent: input.permanent,
    }),
  );
}

/** Answers InvalidUserPoolConfigurationException when the pool does not track devices. */
export async function listUserDevices(
  client: CognitoIdentityProviderClient,
  poolId: string,
  userName: string,
): Promise<UserDevice[]> {
  const devices: UserDevice[] = [];
  let paginationToken: string | undefined;
  do {
    const page = await client.send(
      new AdminListDevicesCommand({
        UserPoolId: poolId,
        Username: userName,
        Limit: PAGE_SIZE,
        PaginationToken: paginationToken,
      }),
    );
    devices.push(...(page.Devices ?? []).map(toDeviceDto));
    paginationToken = page.PaginationToken;
  } while (paginationToken);
  return devices;
}

export async function setDeviceRemembered(
  client: CognitoIdentityProviderClient,
  poolId: string,
  userName: string,
  deviceKey: string,
  isRemembered: boolean,
): Promise<void> {
  await client.send(
    new AdminUpdateDeviceStatusCommand({
      UserPoolId: poolId,
      Username: userName,
      DeviceKey: deviceKey,
      DeviceRememberedStatus: isRemembered ? REMEMBERED : NOT_REMEMBERED,
    }),
  );
}

/** Succeeds for a device that is already forgotten. */
export async function forgetDevice(
  client: CognitoIdentityProviderClient,
  poolId: string,
  userName: string,
  deviceKey: string,
): Promise<void> {
  await client.send(
    new AdminForgetDeviceCommand({ UserPoolId: poolId, Username: userName, DeviceKey: deviceKey }),
  );
}

/** Answers OperationNotEnabledException when the pool does not track sessions. */
export async function listUserSessions(
  client: CognitoIdentityProviderClient,
  poolId: string,
  userName: string,
): Promise<UserSession[]> {
  const { Sessions: sessions = [] } = await client.send(
    new AdminListUserSessionsCommand({ UserPoolId: poolId, Username: userName }),
  );
  return sessions.map((session) => ({
    sessionId: session.SessionId ?? '',
    type: session.SessionType === 'SSO' ? 'SSO' : 'TOKEN',
    clientId: session.ClientId ?? null,
    createdDate: isoDate(session.CreateDate),
    lastActiveDate: isoDate(session.LastActiveDate),
  }));
}

/** Also revokes the tokens of the session. */
export async function revokeUserSession(
  client: CognitoIdentityProviderClient,
  poolId: string,
  userName: string,
  sessionId: string,
): Promise<void> {
  await client.send(
    new AdminRevokeUserSessionCommand({
      UserPoolId: poolId,
      Username: userName,
      SessionId: sessionId,
    }),
  );
}
