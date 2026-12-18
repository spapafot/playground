import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Alert from '@cloudscape-design/components/alert';

import { JsonBlock } from '../../../components/JsonBlock';
import { formatJson } from './schema-format';
import { useExportedSchema } from './schemas-queries';

interface ExportSchemaModalProps {
  registryName: string;
  schemaName: string;
  version: string;
  onDismiss: () => void;
}

/** Built without a capture. The schema of an AWS event as JSON Schema, to copy. */
export function ExportSchemaModal({
  registryName,
  schemaName,
  version,
  onDismiss,
}: ExportSchemaModalProps) {
  const exported = useExportedSchema(registryName, schemaName, version);

  return (
    <Modal
      visible
      size="large"
      header="Export schema"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <Button variant="primary" onClick={onDismiss}>
            Close
          </Button>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Box>Version {version} as JSON Schema Draft 4.</Box>
        {exported.isPending && <StatusIndicator type="loading">Exporting</StatusIndicator>}
        {exported.error && <Alert type="error">{exported.error.message}</Alert>}
        {exported.data && (
          <JsonBlock label="Exported schema" text={formatJson(exported.data)} showCopyButton />
        )}
      </SpaceBetween>
    </Modal>
  );
}
