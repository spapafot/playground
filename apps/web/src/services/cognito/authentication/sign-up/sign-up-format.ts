import type { SchemaAttribute, UserPoolDetail } from '../../cognito-types';
import type { VerifiableAttribute } from '../authentication-types';

export const CUSTOM_ATTRIBUTE_PREFIX = 'custom:';
/** The console's limit for a pool; one request adds at most 25. */
export const MAX_CUSTOM_ATTRIBUTES = 50;
export const MAX_CUSTOM_ATTRIBUTES_PER_REQUEST = 25;

export function isVerifiableAttribute(name: string): name is VerifiableAttribute {
  return name === 'email' || name === 'phone_number';
}

/** The required schema attributes without sub, which every pool requires. */
export function requiredAttributeNames(pool: UserPoolDetail): string[] {
  return pool.schemaAttributes
    .filter((attribute) => attribute.required && attribute.name !== 'sub')
    .map((attribute) => attribute.name);
}

export function customAttributes(pool: UserPoolDetail): SchemaAttribute[] {
  return pool.schemaAttributes.filter((attribute) =>
    attribute.name.startsWith(CUSTOM_ATTRIBUTE_PREFIX),
  );
}
