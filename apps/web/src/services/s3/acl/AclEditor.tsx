import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import type { AclGrant, AclPermission } from '../s3-types';
import {
  ACL_COLUMNS,
  findPermissions,
  getAccountGrants,
  hasPublicGrant,
  PREDEFINED_GRANTEES,
  togglePermission,
  withPermissions,
  type AclColumn,
  type AclResourceType,
  type PredefinedGrantee,
} from './acl-grants';
import { GranteeCell } from './GranteeCell';

interface PermissionCheckboxesProps {
  column: AclColumn;
  granteeName: string;
  permissions: AclPermission[];
  onChange: (permissions: AclPermission[]) => void;
}

function PermissionCheckboxes({
  column,
  granteeName,
  permissions,
  onChange,
}: PermissionCheckboxesProps) {
  return (
    <SpaceBetween direction="horizontal" size="m">
      {column.options.map((option) => (
        <Checkbox
          key={option.permission}
          checked={permissions.includes(option.permission)}
          ariaLabel={`${granteeName}: ${column.header} ${option.label}`}
          onChange={({ detail }) =>
            onChange(togglePermission(permissions, option.permission, detail.checked))
          }
        >
          {option.label}
        </Checkbox>
      ))}
    </SpaceBetween>
  );
}

interface AccountRow {
  grant: AclGrant;
  index: number;
}

interface AclEditorProps {
  resourceType: AclResourceType;
  grants: AclGrant[];
  ownerId: string | null;
  onChange: (grants: AclGrant[]) => void;
  /** One per row of "Access for other AWS accounts", shown once the form was submitted. */
  accountErrors: (string | null)[];
  /** A public grant has to be acknowledged before the form can be saved. */
  isAcknowledged: boolean;
  onAcknowledgedChange: (isAcknowledged: boolean) => void;
}

/** The console's ACL form: checkboxes per grantee, then the grants to other AWS accounts. */
export function AclEditor({
  resourceType,
  grants,
  ownerId,
  onChange,
  accountErrors,
  isAcknowledged,
  onAcknowledgedChange,
}: AclEditorProps) {
  const columns = ACL_COLUMNS[resourceType];
  const accountGrants = getAccountGrants(grants);
  const otherGrants = grants.filter((grant) => grant.grantee !== 'account');

  function changeAccounts(nextAccountGrants: AclGrant[]): void {
    onChange([...otherGrants, ...nextAccountGrants]);
  }

  function changeAccount(index: number, change: Partial<AclGrant>): void {
    changeAccounts(
      accountGrants.map((grant, position) =>
        position === index ? { ...grant, ...change } : grant,
      ),
    );
  }

  const granteeColumns: TableProps.ColumnDefinition<PredefinedGrantee>[] = [
    {
      id: 'grantee',
      header: 'Grantee',
      cell: (grantee) => <GranteeCell grantee={grantee} ownerId={ownerId} />,
      isRowHeader: true,
    },
    ...columns.map((column) => ({
      id: column.id,
      header: column.header,
      cell: (grantee: PredefinedGrantee) => (
        <PermissionCheckboxes
          column={column}
          granteeName={grantee.name}
          permissions={findPermissions(grants, grantee.grantee)}
          onChange={(permissions) =>
            onChange(withPermissions(grants, grantee.grantee, permissions))
          }
        />
      ),
    })),
  ];

  const accountColumns: TableProps.ColumnDefinition<AccountRow>[] = [
    {
      id: 'grantee',
      header: 'Grantee',
      cell: ({ grant, index }) => (
        <FormField errorText={accountErrors[index]} stretch>
          <Input
            value={grant.canonicalId ?? ''}
            placeholder="Enter canonical ID"
            ariaLabel={`Canonical ID of account ${index + 1}`}
            onChange={({ detail }) => changeAccount(index, { canonicalId: detail.value })}
          />
        </FormField>
      ),
    },
    ...columns.map((column) => ({
      id: column.id,
      header: column.header,
      cell: ({ grant, index }: AccountRow) => (
        <PermissionCheckboxes
          column={column}
          granteeName={`Account ${index + 1}`}
          permissions={grant.permissions}
          onChange={(permissions) => changeAccount(index, { permissions })}
        />
      ),
    })),
    {
      id: 'remove',
      header: 'Remove',
      cell: ({ index }) => (
        <Button
          formAction="none"
          ariaLabel={`Remove account ${index + 1}`}
          onClick={() =>
            changeAccounts(accountGrants.filter((_grant, position) => position !== index))
          }
        >
          Remove
        </Button>
      ),
    },
  ];

  return (
    <SpaceBetween size="l">
      <Table
        variant="embedded"
        items={PREDEFINED_GRANTEES[resourceType]}
        columnDefinitions={granteeColumns}
        trackBy="grantee"
        wrapLines
        ariaLabels={{ tableLabel: 'Access control list' }}
      />
      {hasPublicGrant(grants) && (
        <Alert type="warning">
          <SpaceBetween size="xs">
            <span>
              When you grant access to the Everyone or Authenticated users group grantees, anyone in
              the world can access the objects in this bucket.
            </span>
            <Checkbox
              checked={isAcknowledged}
              onChange={({ detail }) => onAcknowledgedChange(detail.checked)}
            >
              I understand the effects of these changes on my objects and buckets.
            </Checkbox>
          </SpaceBetween>
        </Alert>
      )}
      <SpaceBetween size="s">
        <Box variant="h3">Access for other AWS accounts</Box>
        <Table
          variant="embedded"
          items={accountGrants.map((grant, index) => ({ grant, index }))}
          columnDefinitions={accountColumns}
          trackBy={(row) => String(row.index)}
          wrapLines
          ariaLabels={{ tableLabel: 'Access for other AWS accounts' }}
          empty={`No other AWS accounts associated with the ${resourceType}.`}
        />
        <Button
          formAction="none"
          onClick={() =>
            changeAccounts([
              ...accountGrants,
              { grantee: 'account', canonicalId: '', permissions: [] },
            ])
          }
        >
          Add grantee
        </Button>
      </SpaceBetween>
    </SpaceBetween>
  );
}
