import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';

import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { usePolicyDefinition } from '../safeguards-queries';
import type { Policy } from '../safeguards-types';
import { DefinitionTables } from './DefinitionTables';
import { EditDefinitionModal } from './EditDefinitionModal';

/** The DRAFT definition's types, variables and rules; built without a capture. */
export function PolicyDefinitionSection({ policy }: { policy: Policy }) {
  const [isEditing, setIsEditing] = useState(false);
  const { data: definition, error, isPending, refetch } = usePolicyDefinition(policy.id);
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="The types, variables and rules of the working draft."
          actions={<Button onClick={() => setIsEditing(true)}>Edit definition</Button>}
        >
          Definition
        </Header>
      }
    >
      {error ? (
        <ResourceErrorAlert
          error={error}
          resourceLabel="definition"
          onRetry={() => void refetch()}
        />
      ) : isPending ? (
        <LoadingState text="Loading definition" />
      ) : (
        <DefinitionTables definition={definition} />
      )}
      {isEditing && <EditDefinitionModal policy={policy} onDismiss={() => setIsEditing(false)} />}
    </Container>
  );
}
