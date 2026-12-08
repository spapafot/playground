import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import type { EnvironmentDraft } from './task-definition-form-model';

const BULK_EDIT_ROWS = 12;

/** "KEY=value" lines to plain-value rows; lines without "=" or a key are skipped. */
export function parseEnvironmentLines(text: string): EnvironmentDraft[] {
  return text.split('\n').flatMap((line) => {
    const separator = line.indexOf('=');
    if (separator <= 0) return [];
    const key = line.slice(0, separator).trim();
    return key ? [{ key, valueType: 'value' as const, value: line.slice(separator + 1) }] : [];
  });
}

interface BulkEditEnvironmentModalProps {
  environment: EnvironmentDraft[];
  onDismiss: () => void;
  onSave: (environment: EnvironmentDraft[]) => void;
}

/**
 * "Bulk edit" (built without a capture): the plain-value variables as KEY=value lines. Secrets
 * (ValueFrom rows) are kept as they are.
 */
export function BulkEditEnvironmentModal({
  environment,
  onDismiss,
  onSave,
}: BulkEditEnvironmentModalProps) {
  const [text, setText] = useState(() =>
    environment
      .filter((row) => row.valueType === 'value')
      .map((row) => `${row.key}=${row.value}`)
      .join('\n'),
  );

  function save(): void {
    const secrets = environment.filter((row) => row.valueType === 'valueFrom');
    onSave([...parseEnvironmentLines(text), ...secrets]);
  }

  return (
    <Modal
      visible
      size="medium"
      header="Bulk edit environment variables"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" formAction="none" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" formAction="none" onClick={save}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <FormField
        label="Environment variables"
        description="One variable per line, as KEY=value. Variables with a ValueFrom are not listed and stay as they are."
        stretch
      >
        <Textarea
          value={text}
          rows={BULK_EDIT_ROWS}
          ariaLabel="Environment variables as KEY=value lines"
          onChange={({ detail }) => setText(detail.value)}
        />
      </FormField>
    </Modal>
  );
}
