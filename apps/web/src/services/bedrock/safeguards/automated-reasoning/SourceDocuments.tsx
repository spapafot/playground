import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useReportError } from '../../../../shell/notifications';
import { downloadTextFile } from '../../../../utils/download-text-file';
import { useReadSourceDocument } from '../safeguards-queries';
import type { BuildResults, SourceDocument } from '../safeguards-types';

const MIME_TYPES: Record<string, string> = { txt: 'text/plain', pdf: 'application/pdf' };

function saveDocument({ name, contentType, contentBase64 }: SourceDocument): void {
  const bytes = Uint8Array.from(atob(contentBase64), (character) => character.charCodeAt(0));
  downloadTextFile(name, bytes, MIME_TYPES[contentType] ?? 'application/octet-stream');
}

interface SourceDocumentsProps {
  policyId: string;
  workflowId: string;
  documents: BuildResults['sourceDocuments'];
}

/** The documents that a build started with. A download reads the document only then. */
export function SourceDocuments({ policyId, workflowId, documents }: SourceDocumentsProps) {
  const reportError = useReportError();
  const readDocument = useReadSourceDocument(policyId, workflowId);

  function download(assetId: string): void {
    readDocument.mutate(assetId, {
      onSuccess: saveDocument,
      onError: (error) => reportError(error, 'Failed to download the source document'),
    });
  }

  return (
    <SpaceBetween size="s">
      {documents.map(({ assetId, name }) => (
        <SpaceBetween key={assetId} direction="horizontal" size="s" alignItems="center">
          <Box>{name}</Box>
          <Button
            iconName="download"
            ariaLabel={`Download ${name}`}
            loading={readDocument.isPending && readDocument.variables === assetId}
            onClick={() => download(assetId)}
          >
            Download
          </Button>
        </SpaceBetween>
      ))}
    </SpaceBetween>
  );
}
