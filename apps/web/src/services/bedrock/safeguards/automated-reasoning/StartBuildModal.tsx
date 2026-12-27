import Alert from '@cloudscape-design/components/alert';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../../components/dialog-failure';
import { FormModal } from '../../../../components/FormModal';
import { useNotifications } from '../../../../shell/notifications';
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
        { policyId, build: { type: 'INGEST_CONTENT', document } },
        {
          onSuccess: () => {
            notify({ type: 'success', content: `The build of ${document.name} has started.` });
            onDismiss();
          },
        },
      );
    } catch {
      setReadError('The file could not be read.');
    } finally {
      setIsReading(false);
    }
  }

  return (
    <FormModal
      size="large"
      header="Start build"
      saveLabel="Start build"
      saving={isReading || startBuild.isPending}
      error={dialogFailure(startBuild.error, 'Failed to start the policy build')}
      onSave={() => void start()}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <Alert type="info">
          The emulator reads no document and extracts no rules from one. The build leaves the
          definition as it is.
        </Alert>
        <DocumentSourceFields
          values={values}
          errors={readError ? { ...errors, file: readError } : errors}
          onChange={(change) => {
            setReadError(undefined);
            setValues((current) => ({ ...current, ...change }));
          }}
        />
      </SpaceBetween>
    </FormModal>
  );
}
