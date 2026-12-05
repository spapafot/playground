import Box from '@cloudscape-design/components/box';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import { useState } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { useMasterPassword } from './databases-queries';

const MASKED_PASSWORD = '********';

/** The master password, masked until "Show" fetches it; it is never kept after "Hide". */
export function PasswordValue({ databaseName }: { databaseName: string }) {
  const [isShown, setShown] = useState(false);
  const password = useMasterPassword(databaseName, 'CURRENT', isShown);

  if (!isShown) {
    return (
      <SpaceBetween direction="horizontal" size="xs" alignItems="center">
        <Box>{MASKED_PASSWORD}</Box>
        <Link variant="primary" onFollow={() => setShown(true)} ariaLabel="Show password">
          Show
        </Link>
      </SpaceBetween>
    );
  }
  const hideLink = (
    <Link variant="primary" onFollow={() => setShown(false)} ariaLabel="Hide password">
      Hide
    </Link>
  );
  if (password.error) {
    return (
      <SpaceBetween direction="horizontal" size="xs" alignItems="center">
        <Box color="text-status-error">{password.error.message}</Box>
        {hideLink}
      </SpaceBetween>
    );
  }
  if (!password.data) return <Spinner />;
  return (
    <SpaceBetween direction="horizontal" size="xs" alignItems="center">
      <CopyableValue label="Password" value={password.data.value}>
        <Box variant="code">{password.data.value}</Box>
      </CopyableValue>
      {hideLink}
    </SpaceBetween>
  );
}
