import type { TableProps } from '@cloudscape-design/components/table';

import { RouterLink } from '../../../components/RouterLink';
import { formatEntityType } from '../iam-format';
import { iamPaths } from '../iam-paths';
import type { PolicyEntityRef } from '../iam-queries';
import type { EntityType, PolicyEntity, PrincipalKind } from '../iam-types';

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

export const ENTITY_COLUMN_DEFINITIONS: TableProps.ColumnDefinition<EntityRow>[] = [
  {
    id: 'name',
    header: 'Entity name',
    cell: (entity) => (
      <RouterLink href={iamPaths.principal(KIND_BY_ENTITY_TYPE[entity.type], entity.name)}>
        {entity.name}
      </RouterLink>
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
