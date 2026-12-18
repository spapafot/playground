import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import { useNavigate } from 'react-router-dom';

import { EMPTY_VALUE } from '../../../config';
import type { AccessPointScope } from './access-points-types';

interface AccessPointScopeSectionProps {
  scope: AccessPointScope;
  editPath: string;
}

export function AccessPointScopeSection({ scope, editPath }: AccessPointScopeSectionProps) {
  const navigate = useNavigate();
  const isLimited = scope.prefixes.length > 0 || scope.permissions.length > 0;

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="The prefixes and API operations that this access point allows in its directory bucket."
          actions={
            <Button ariaLabel="Edit access point scope" onClick={() => navigate(editPath)}>
              Edit
            </Button>
          }
        >
          Access point scope
        </Header>
      }
    >
      {isLimited ? (
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Prefixes', value: scope.prefixes.join(', ') || EMPTY_VALUE },
            { label: 'Permissions', value: scope.permissions.join(', ') || EMPTY_VALUE },
          ]}
        />
      ) : (
        <Box>
          No scope. The access point allows all prefixes in the directory bucket and all API
          operations.
        </Box>
      )}
    </Container>
  );
}
