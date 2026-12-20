import type { TableProps } from '@cloudscape-design/components/table';

import { RouterLink } from '../../../components/RouterLink';
import { formatEntityType } from '../iam-format';
import { iamPaths } from '../iam-paths';
import { type PolicyEntityRef, useRoles } from '../iam-queries';
import type { EntityType, PolicyEntity, PrincipalKind } from '../iam-types';
import { LockedName } from '../protected-entities/LockedName';
import { useProtectedReasons } from '../protected-entities/protected-entities';

export const KIND_BY_ENTITY_TYPE: Record<EntityType, PrincipalKind> = {
  Role: 'role',
  User: 'user',
  Group: 'group',
};

export interface EntityRow {
  name: string;
  type: EntityType;
}

export function entityKey(entity: EntityRow): string {
  return `${entity.type}:${entity.name}`;
}

export function toEntityRef(entity: EntityRow): PolicyEntityRef {
  return { kind: KIND_BY_ENTITY_TYPE[entity.type], name: entity.name };
}

export function toEntityRow(entity: PolicyEntity): EntityRow {
  return { name: entity.name, type: entity.type };
}

export function matchesEntity(entity: EntityRow, filteringText: string): boolean {
  return entity.name.toLowerCase().includes(filteringText.trim().toLowerCase());
}

export type EntityLockedReason = (entity: EntityRow) => string | undefined;

/**
 * Why a role, user or group can't take a policy change from Playground: its own user and groups,
 * and the service-linked roles (protected-entities.ts).
 */
export function useEntityLockedReason(): EntityLockedReason {
  const protectedReasons = useProtectedReasons();
  const roles = useRoles();
  const serviceLinkedRoleNames = new Set(
    (roles.data ?? []).filter((role) => role.isServiceLinked).map((role) => role.roleName),
  );
  return (entity) =>
    protectedReasons.principal(
      KIND_BY_ENTITY_TYPE[entity.type],
      entity.name,
      serviceLinkedRoleNames.has(entity.name),
    );
}

/** Entity name and type; a locked entity shows why under its name. */
export const entityColumns = (
  lockedReasonOf: EntityLockedReason,
): TableProps.ColumnDefinition<EntityRow>[] => [
  {
    id: 'name',
    header: 'Entity name',
    cell: (entity) => (
      <LockedName reason={lockedReasonOf(entity)}>
        <RouterLink href={iamPaths.principal(KIND_BY_ENTITY_TYPE[entity.type], entity.name)}>
          {entity.name}
        </RouterLink>
      </LockedName>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'type',
    header: 'Entity type',
    cell: (entity) => formatEntityType(entity.type),
    sortingField: 'type',
  },
];
