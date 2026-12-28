import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';

import { LoadingState } from '../../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { useBuildResults } from '../../safeguards-queries';
import type { BuildWorkflow } from '../../safeguards-types';
import { SourceDocuments } from '../SourceDocuments';

interface SourceContentProps {
  policyId: string;
  /** The newest completed build that started with a document. */
  build: BuildWorkflow | undefined;
}

/** "Source content" without the statements that AWS extracts, as the emulator reads no document. */
export function SourceContent({ policyId, build }: SourceContentProps) {
  const results = useBuildResults(policyId, build?.id ?? '', build !== undefined);
  const documents = results.data?.sourceDocuments ?? [];

  function renderDocuments() {
    if (results.error) {
      return (
        <ResourceErrorAlert
          error={results.error}
          resourceLabel="source content"
          onRetry={() => void results.refetch()}
        />
      );
    }
    if (build && results.isPending) return <LoadingState text="Loading source content" />;
    if (build && documents.length > 0) {
      return <SourceDocuments policyId={policyId} workflowId={build.id} documents={documents} />;
    }
    return (
      <Box textAlign="center" color="text-body-secondary">
        <b>No source content</b>
        <Box variant="p" color="inherit">
          No completed build of this policy started with a document.
        </Box>
      </Box>
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="The emulator reads no document, so it extracts no statements from the source content."
        >
          Source content
        </Header>
      }
    >
      {renderDocuments()}
    </Container>
  );
}
