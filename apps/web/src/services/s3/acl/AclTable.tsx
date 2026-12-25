import Table, { type TableProps } from '@cloudscape-design/components/table';
import type { ReactNode } from 'react';

import { EMPTY_VALUE } from '../../../config';
import type { AccessControlList, AclPermission } from '../s3-types';
import {
  ACL_COLUMNS,
  describePermissions,
  findPermissions,
  getAccountGrants,
  PREDEFINED_GRANTEES,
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
      cell: (row: AclRow) => describePermissions(row.permissions, column) || EMPTY_VALUE,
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
