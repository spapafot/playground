import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Textarea from '@cloudscape-design/components/textarea';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../../../api/client';
import { JsonEditor } from '../../../../../components/JsonEditor';
import { useNotifications } from '../../../../../shell/notifications';
import { logSettingsApi } from './log-settings-api';
import { useSaveTransformer } from './log-settings-queries';
import type { TransformedEvent, TransformerProcessor } from './log-settings-types';
import { FIRST_PROCESSORS, parseProcessors, STARTER_PROCESSORS } from './transformer-form';

const EDITOR_HEIGHT = 240;
const TEST_ROWS = 4;

interface EditTransformerModalProps {
  logGroupName: string;
  processors: TransformerProcessor[] | null;
  onDismiss: () => void;
}

function messagesOf(text: string): string[] {
  return text.split('\n').filter((line) => line.trim().length > 0);
}

/**
 * Built without a capture. The console builds the processor list with a form per processor;
 * here the list is edited as the JSON PutTransformer takes, and can be tested before saving.
 */
export function EditTransformerModal({
  logGroupName,
  processors,
  onDismiss,
}: EditTransformerModalProps) {
  const { notify } = useNotifications();
  const save = useSaveTransformer(logGroupName);
  const [text, setText] = useState(
    processors ? JSON.stringify(processors, null, 2) : STARTER_PROCESSORS,
  );
  const [editorError, setEditorError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | undefined>();
  const [testMessages, setTestMessages] = useState('');
  const [testError, setTestError] = useState<string | undefined>();
  const test = useMutation<TransformedEvent[], ApiError, TransformerProcessor[]>({
    mutationFn: (parsed) => logSettingsApi.testTransformer(parsed, messagesOf(testMessages)),
  });

  function parsedOrError(): TransformerProcessor[] | undefined {
    const parsed = parseProcessors(text);
    setEditorError(parsed.error);
    return parsed.processors;
  }

  function runTest(): void {
    const parsed = parsedOrError();
    if (!parsed) return;
    if (messagesOf(testMessages).length === 0) {
      setTestError('Enter at least one log event message.');
      return;
    }
    setTestError(undefined);
    test.mutate(parsed);
  }

  function submit(): void {
    const parsed = parsedOrError();
    if (!parsed) return;
    setFormError(undefined);
    save.mutate(parsed, {
      onSuccess: () => {
        notify({ type: 'success', content: `The transformer of ${logGroupName} was saved.` });
        onDismiss();
      },
      onError: (error) => setFormError(error.message),
    });
  }

  return (
    <Modal
      visible
      size="large"
      header={processors ? 'Edit transformer' : 'Create transformer'}
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={onDismiss}>Cancel</Button>
            <Button variant="primary" loading={save.isPending} onClick={submit}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <Form errorText={formError}>
        <SpaceBetween size="l">
          <FormField
            label="Processors"
            description={`The processors run in order on each ingested event. The first one is a parser: ${FIRST_PROCESSORS.join(', ')}.`}
            errorText={editorError}
          >
            <JsonEditor
              value={text}
              ariaLabel="Processors"
              height={EDITOR_HEIGHT}
              onChange={setText}
            />
          </FormField>
          <FormField
            label="Test transformer - optional"
            description="Log event messages to transform, one per line."
            errorText={testError ?? test.error?.message}
          >
            <SpaceBetween size="xs">
              <Textarea
                value={testMessages}
                rows={TEST_ROWS}
                ariaLabel="Test log event messages"
                onChange={({ detail }) => setTestMessages(detail.value)}
              />
              <Button loading={test.isPending} onClick={runTest}>
                Test transformer
              </Button>
            </SpaceBetween>
          </FormField>
          {test.data && (
            <Table
              variant="embedded"
              items={test.data}
              columnDefinitions={[
                { id: 'event', header: 'Event number', cell: (event) => event.eventNumber },
                { id: 'original', header: 'Original log', cell: (event) => event.message },
                {
                  id: 'transformed',
                  header: 'Transformed log',
                  cell: (event) => event.transformedMessage,
                },
              ]}
            />
          )}
        </SpaceBetween>
      </Form>
    </Modal>
  );
}
