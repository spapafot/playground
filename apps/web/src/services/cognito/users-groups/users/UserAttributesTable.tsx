import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { formatValue } from '../user-format';
import { usersGroupsPaths } from '../users-groups-paths';
import type { CognitoUser, UserAttribute } from '../users-groups-types';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<UserAttribute>[] = [
  {
    id: 'name',
    header: 'Attribute name',
    cell: (attribute) => attribute.name,
    isRowHeader: true,
  },
  { id: 'value', header: 'Value', cell: (attribute) => formatValue(attribute.value) },
];

export function UserAttributesTable({ poolId, user }: { poolId: string; user: CognitoUser }) {
  const navigate = useNavigate();
  return (
    <Table
      items={user.attributes}
      columnDefinitions={COLUMN_DEFINITIONS}
      variant="container"
      wrapLines
      ariaLabels={{ tableLabel: 'User attributes' }}
      empty={<EmptyState title="No attributes" description="This user has no attributes." />}
      header={
        <Header
          variant="h2"
          counter={`(${user.attributes.length})`}
          info={<InfoLink topic="User attributes" />}
          description="View and edit this user's attributes. User ID (sub) cannot be changed."
          actions={
            <Button
              ariaLabel="Edit user attributes"
              onClick={() => navigate(usersGroupsPaths.editUserAttributes(poolId, user.userName))}
            >
              Edit
            </Button>
          }
        >
          User attributes
        </Header>
      }
    />
  );
}
