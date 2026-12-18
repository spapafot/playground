import Table, { type TableProps } from '@cloudscape-design/components/table';
import type { ReactNode } from 'react';

import { EMPTY_VALUE } from '../../../config';
import type { AccessControlList, AclPermission } from '../s3-types';
import {
  ACL_COLUMNS,
  findPermissions,
  getAccountGrants,
  PREDEFINED_GRANTEES,
  type AclColumn,
  type AclResourceType,
} from './acl-grants';
import { GranteeCell } from './GranteeCell';

interface AclRow {
  id: string;
  grantee: ReactNode;
  permissions: AclPermission[];
}

function toRows(acl: AccessControlList, resourceType: AclResourceType): AclRow[] {
  return [
    ...PREDEFINED_GRANTEES[resourceType].map((grantee) => ({
      id: grantee.grantee,
      grantee: <GranteeCell grantee={grantee} ownerId={acl.ownerId} />,
      permissions: findPermissions(acl.grants, grantee.grantee),
    })),
    ...getAccountGrants(acl.grants).map((grant) => ({
      id: grant.canonicalId ?? '',
      grantee: `Canonical ID: ${grant.canonicalId ?? EMPTY_VALUE}`,
      permissions: grant.permissions,
    })),
  ];
}

function formatPermissions(permissions: AclPermission[], column: AclColumn): string {
  const granted = column.options.filter((option) => permissions.includes(option.permission));
  return granted.map((option) => option.label).join(', ') || EMPTY_VALUE;
}

interface AclTableProps {
  acl: AccessControlList;
  resourceType: AclResourceType;
}

/** The read-only grantee table of the bucket's and the object's Permissions tab. */
export function AclTable({ acl, resourceType }: AclTableProps) {
  const columnDefinitions: TableProps.ColumnDefinition<AclRow>[] = [
    { id: 'grantee', header: 'Grantee', cell: (row) => row.grantee, isRowHeader: true },
    ...ACL_COLUMNS[resourceType].map((column) => ({
      id: column.id,
      header: column.header,
      cell: (row: AclRow) => formatPermissions(row.permissions, column),
    })),
  ];
  return (
    <Table
      variant="embedded"
      items={toRows(acl, resourceType)}
      columnDefinitions={columnDefinitions}
      trackBy="id"
      wrapLines
      ariaLabels={{ tableLabel: 'Access control list' }}
    />
  );
}
