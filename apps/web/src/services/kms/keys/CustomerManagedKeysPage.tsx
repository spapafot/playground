import Button from '@cloudscape-design/components/button';
import { useNavigate } from 'react-router-dom';

import { kmsPaths } from '../kms-paths';
import { KeyActions } from './KeyActions';
import { KeysTable } from './KeysTable';

export const CUSTOMER_MANAGED_KEYS_TITLE = 'Customer managed keys';

export function CustomerManagedKeysPage() {
  const navigate = useNavigate();
  return (
    <KeysTable
      manager="CUSTOMER"
      title={CUSTOMER_MANAGED_KEYS_TITLE}
      actions={(selectedKeys) => (
        <>
          <KeyActions keys={selectedKeys} />
          <Button variant="primary" onClick={() => navigate(kmsPaths.createKey)}>
            Create key
          </Button>
        </>
      )}
    />
  );
}
