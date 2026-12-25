import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { DialogError } from '../../../components/DialogError';
import { CODE_BINDING_LANGUAGE_LABELS } from './schema-format';
import { CODE_BINDING_LANGUAGES, type CodeBindingLanguage } from './schema-types';
import { codeBindingDownloadUrl } from './schemas-api';
import { useCodeBinding, useGenerateCodeBinding } from './schemas-queries';

const DEFAULT_LANGUAGE: CodeBindingLanguage = 'Java8';
const COMPLETE = 'CREATE_COMPLETE';
const FAILED = 'CREATE_FAILED';

interface CodeBindingsModalProps {
  registryName: string;
  schemaName: string;
  version: string;
  onDismiss: () => void;
}

/**
 * Built without a capture. "Download code bindings": EventBridge generates the code of a language
 * once and answers at once for a language it has generated before.
 */
export function CodeBindingsModal({
  registryName,
  schemaName,
  version,
  onDismiss,
}: CodeBindingsModalProps) {
  const [language, setLanguage] = useState<CodeBindingLanguage>(DEFAULT_LANGUAGE);
  const generation = useGenerateCodeBinding(registryName, schemaName);
  const isRequested = generation.isSuccess && generation.variables.language === language;
  const codeBinding = useCodeBinding(registryName, schemaName, language, version, isRequested);
  const status = isRequested ? codeBinding.data?.status : undefined;
  const isReady = status === COMPLETE;
  const failure = dialogFailure(generation.error, 'Failed to generate code bindings');
  const isGenerating =
    generation.isPending || (status !== undefined && !isReady && status !== FAILED);

  function generate(): void {
    generation.mutate({ language, version });
  }

  return (
    <Modal
      visible
      header="Download code bindings"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            {isReady ? (
              <Button
                variant="primary"
                href={codeBindingDownloadUrl(registryName, schemaName, language, version)}
                download={`${schemaName}-${language}.zip`}
                onClick={onDismiss}
              >
                Download
              </Button>
            ) : (
              <Button variant="primary" loading={isGenerating} onClick={generate}>
                Generate
              </Button>
            )}
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <Box>
          Code bindings are classes for the events of version {version} of {schemaName}, in a zip
          file.
        </Box>
        <FormField label="Code binding language">
          <Select
            selectedOption={{ value: language, label: CODE_BINDING_LANGUAGE_LABELS[language] }}
            options={CODE_BINDING_LANGUAGES.map((value) => ({
              value,
              label: CODE_BINDING_LANGUAGE_LABELS[value],
            }))}
            onChange={({ detail }) =>
              setLanguage((detail.selectedOption.value ?? DEFAULT_LANGUAGE) as CodeBindingLanguage)
            }
          />
        </FormField>
        {isReady && <StatusIndicator type="success">Ready to download</StatusIndicator>}
        {isGenerating && <StatusIndicator type="loading">Generating</StatusIndicator>}
        {status === FAILED && (
          <Alert type="error">EventBridge could not generate the code. Generate it again.</Alert>
        )}
        {failure && <DialogError error={failure} />}
        {codeBinding.error && <Alert type="error">{codeBinding.error.message}</Alert>}
      </SpaceBetween>
    </Modal>
  );
}
