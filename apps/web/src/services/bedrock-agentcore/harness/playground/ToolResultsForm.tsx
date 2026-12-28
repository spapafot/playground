import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import type { ToolRequest } from './use-harness-chat';

interface ToolResultsFormProps {
  requests: readonly ToolRequest[];
  isSending: boolean;
  /** The results by the ID of the tool use. */
  onSend: (results: Record<string, string>) => void;
}

/** Built without a capture. What the tools returned, which the caller of the harness has to say. */
export function ToolResultsForm({ requests, isSending, onSend }: ToolResultsFormProps) {
  const [results, setResults] = useState<Record<string, string>>({});
  return (
    <SpaceBetween size="m">
      {requests.map(({ toolUseId, name }) => (
        <FormField
          key={toolUseId}
          label={`Result of ${name}`}
          description="The emulator runs no tool for a harness. Enter what the tool returns."
          stretch
        >
          <Textarea
            value={results[toolUseId] ?? ''}
            rows={3}
            onChange={({ detail }) =>
              setResults((current) => ({ ...current, [toolUseId]: detail.value }))
            }
          />
        </FormField>
      ))}
      <DoubleClickGuard>
        <Button variant="primary" loading={isSending} onClick={() => onSend(results)}>
          Send result
        </Button>
      </DoubleClickGuard>
    </SpaceBetween>
  );
}
