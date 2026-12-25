import type { SchemaAttribute } from '../../cognito-types';
import type { UserAttribute, UserAttributeChanges } from '../users-groups-types';

/** Every user has it, and nobody can change it. */
const SUB_ATTRIBUTE = 'sub';

/** The schema attributes the attribute editor offers: mutable ones, sub and dev-only left out. */
export function editableAttributes(schema: readonly SchemaAttribute[]): SchemaAttribute[] {
  return schema.filter(
    (attribute) =>
      attribute.mutable && !attribute.developerOnly && attribute.name !== SUB_ATTRIBUTE,
  );
}

const CONTACT_ATTRIBUTES = ['email', 'phone_number'];
const CONTACT_PAIRS = CONTACT_ATTRIBUTES.map((name) => [name, `${name}_verified`]);

/** The email address and phone number, each with whether it is verified. */
export function contactAttributes(attributes: readonly UserAttribute[]): UserAttribute[] {
  const names = new Set(CONTACT_PAIRS.flat());
  return attributes.filter(({ name }) => names.has(name));
}

/** A new email address or phone number resets whether it is verified, so both go together. */
function withContactPairs(changedNames: ReadonlySet<string>): Set<string> {
  const changedPairs = CONTACT_PAIRS.filter((pair) => pair.some((name) => changedNames.has(name)));
  return new Set([...changedNames, ...changedPairs.flat()]);
}

/**
 * New and changed values go to AdminUpdateUserAttributes; names that are gone go to
 * AdminDeleteUserAttributes.
 */
export function diffUserAttributes(
  original: readonly UserAttribute[],
  edited: readonly UserAttribute[],
): Omit<UserAttributeChanges, 'loaded'> {
  const originalValues = new Map(original.map((attribute) => [attribute.name, attribute.value]));
  const editedNames = new Set(edited.map((attribute) => attribute.name));
  const changedNames = withContactPairs(
    new Set(
      edited.flatMap(({ name, value }) => (originalValues.get(name) === value ? [] : [name])),
    ),
  );
  return {
    attributes: edited.filter(({ name }) => changedNames.has(name)),
    removedAttributeNames: original
      .map((attribute) => attribute.name)
      .filter((name) => !editedNames.has(name)),
  };
}

export function hasAttributeChanges(changes: Omit<UserAttributeChanges, 'loaded'>): boolean {
  return changes.attributes.length > 0 || changes.removedAttributeNames.length > 0;
}
