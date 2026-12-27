import type { SchemaAttribute } from '../../cognito-types';
import type { AppClientDetail } from '../applications-types';

/** Cognito sets these itself, so no app client can write them. */
const NEVER_WRITABLE = new Set(['email_verified', 'phone_number_verified']);
const CUSTOM_PREFIX = 'custom:';

export interface AttributePermissions {
  readAttributes: string[];
  writeAttributes: string[];
}

export type PermissionErrors = Partial<Record<keyof AttributePermissions, string>>;

export function isWritable(attribute: SchemaAttribute): boolean {
  return attribute.mutable && !NEVER_WRITABLE.has(attribute.name);
}

/** The attributes that permissions apply to, custom ones last. Every client can read "sub". */
export function permissionAttributes(schema: readonly SchemaAttribute[]): SchemaAttribute[] {
  const isCustom = (attribute: SchemaAttribute) => attribute.name.startsWith(CUSTOM_PREFIX);
  return schema
    .filter((attribute) => attribute.name !== 'sub' && !attribute.developerOnly)
    .sort(
      (first, second) =>
        Number(isCustom(first)) - Number(isCustom(second)) || first.name.localeCompare(second.name),
    );
}

/** What the client has access to: a client without a list of its own has access to everything. */
export function permissionsFromDetail(
  appClient: AppClientDetail,
  attributes: readonly SchemaAttribute[],
): AttributePermissions {
  return {
    readAttributes: appClient.readAttributes ?? attributes.map(({ name }) => name),
    writeAttributes:
      appClient.writeAttributes ?? attributes.filter(isWritable).map(({ name }) => name),
  };
}

/** Rules of AWS; the emulator also takes other lists. */
export function validatePermissions(
  { readAttributes, writeAttributes }: AttributePermissions,
  attributes: readonly SchemaAttribute[],
): PermissionErrors {
  const errors: PermissionErrors = {};
  // Cognito reads an empty list as "every attribute"
  if (readAttributes.length === 0) {
    errors.readAttributes = 'Choose at least one attribute that the app client can read.';
  }
  const missing = attributes
    .filter(
      (attribute) =>
        attribute.required && attribute.mutable && !writeAttributes.includes(attribute.name),
    )
    .map(({ name }) => name);
  const notWritable = writeAttributes.filter((name) => NEVER_WRITABLE.has(name));
  if (missing.length > 0) {
    errors.writeAttributes = `Required attributes must be writable: ${missing.join(', ')}.`;
  } else if (notWritable.length > 0) {
    errors.writeAttributes = `An app client cannot write ${notWritable.join(' or ')}.`;
  } else if (writeAttributes.length === 0) {
    errors.writeAttributes = 'Choose at least one attribute that the app client can write.';
  }
  return errors;
}
