import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useStartBuildWorkflow } from '../safeguards-queries';
import { DocumentSourceFields } from './DocumentSourceFields';
import {
  emptyDocumentSource,
  hasDocumentErrors,
  readDocument,
  validateDocumentSource,
  type DocumentSourceValues,
} from './policy-form';

interface StartBuildModalProps {
  policyId: string;
  onDismiss: () => void;
}

/** Built without a capture: another INGEST_CONTENT build with a new document. */
export function StartBuildModal({ policyId, onDismiss }: StartBuildModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const startBuild = useStartBuildWorkflow();
  const [values, setValues] = useState<DocumentSourceValues>(emptyDocumentSource);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [readError, setReadError] = useState<string>();
  const [isReading, setIsReading] = useState(false);
  const errors = hasSubmitted ? validateDocumentSource(values) : {};

  async function start(): Promise<void> {
    setHasSubmitted(true);
    if (hasDocumentErrors(validateDocumentSource(values))) return;
    setIsReading(true);
    try {
      const document = await readDocument(values);
      startBuild.mutate(
        { policyId, document },
        {
          onSuccess: () => {
            notify({ type: 'success', content: `The build of ${document.name} has started.` });
            onDismiss();
          },
          onError: (error) => reportError(error, 'Failed to start the policy build'),
        },
      );
    } catch {
      setReadError('The file could not be read.');
    } finally {
      setIsReading(false);
    }
  }

  return (
    <Modal
      visible
      size="large"
      header="Start build"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={isReading || startBuild.isPending}
              onClick={() => void start()}
            >
              Start build
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <DocumentSourceFields
        values={values}
        errors={readError ? { ...errors, file: readError } : errors}
        onChange={(change) => {
          setReadError(undefined);
          setValues((current) => ({ ...current, ...change }));
        }}
      />
    </Modal>
  );
}
