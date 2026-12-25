import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';

import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { usePolicyDefinition } from '../safeguards-queries';
import { DefinitionTables } from './DefinitionTables';

/** The DRAFT definition's types, variables and rules; built without a capture. */
export function PolicyDefinitionSection({ policyId }: { policyId: string }) {
  const { data: definition, error, isPending, refetch } = usePolicyDefinition(policyId);
  return (
    <Container
      header={
        <Header variant="h2" description="The types, variables and rules of the working draft.">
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
    </Container>
  );
}
