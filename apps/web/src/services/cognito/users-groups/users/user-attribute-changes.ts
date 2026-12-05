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

/**
 * New and changed values go to AdminUpdateUserAttributes; names that are gone go to
 * AdminDeleteUserAttributes.
 */
export function diffUserAttributes(
  original: readonly UserAttribute[],
  edited: readonly UserAttribute[],
): UserAttributeChanges {
  const originalValues = new Map(original.map((attribute) => [attribute.name, attribute.value]));
  const editedNames = new Set(edited.map((attribute) => attribute.name));
  return {
    attributes: edited.filter(
      (attribute) => originalValues.get(attribute.name) !== attribute.value,
    ),
    removedAttributeNames: original
      .map((attribute) => attribute.name)
      .filter((name) => !editedNames.has(name)),
  };
}

export function hasAttributeChanges(changes: UserAttributeChanges): boolean {
  return changes.attributes.length > 0 || changes.removedAttributeNames.length > 0;
}
