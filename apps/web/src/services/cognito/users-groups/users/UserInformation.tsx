import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { CopyableValue } from '../../../../components/CopyableValue';
import { EMPTY_VALUE } from '../../../../config';
import { formatCognitoDateTime } from '../../cognito-format';
import { ConfirmationStatus } from '../components/ConfirmationStatus';
import { UserStatusIndicator } from '../components/UserStatusIndicator';
import { formatValue, formatVerified } from '../user-format';
import type { CognitoUser } from '../users-groups-types';

const COLUMNS = 3;

/** Built without a capture: the fields the spec lists for "User information". */
export function UserInformation({ user }: { user: CognitoUser }) {
  return (
    <Container header={<Header variant="h2">User information</Header>}>
      <KeyValuePairs
        columns={COLUMNS}
        items={[
          { label: 'User name', value: <CopyableValue label="User name" value={user.userName} /> },
          {
            label: 'User ID (Sub)',
            value: user.sub ? (
              <CopyableValue label="User ID (Sub)" value={user.sub} />
            ) : (
              EMPTY_VALUE
            ),
          },
          { label: 'Email', value: formatValue(user.email) },
          { label: 'Email verified', value: formatVerified(user.email, user.emailVerified) },
          { label: 'Phone number', value: formatValue(user.phoneNumber) },
          {
            label: 'Phone number verified',
            value: formatVerified(user.phoneNumber, user.phoneNumberVerified),
          },
          { label: 'Confirmation status', value: <ConfirmationStatus status={user.userStatus} /> },
          { label: 'Status', value: <UserStatusIndicator enabled={user.enabled} /> },
          { label: 'Created time', value: formatCognitoDateTime(user.createdDate) },
          { label: 'Last updated time', value: formatCognitoDateTime(user.lastModifiedDate) },
        ]}
      />
    </Container>
  );
}
