import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Textarea from '@cloudscape-design/components/textarea';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../../../api/client';
import { useLoadedState } from '../../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../../components/ChangedElsewhereAlert';
import { JsonEditor } from '../../../../../components/JsonEditor';
import { useNotifications } from '../../../../../shell/notifications';
import { isSameValue } from '../../../../../utils/changed-fields';
import { logSettingsApi } from './log-settings-api';
import { logSettingsQueryKeys, useSaveTransformer } from './log-settings-queries';
import type { TransformedEvent, Transformer, TransformerProcessor } from './log-settings-types';
import { ProcessorFormEditor } from './ProcessorFormEditor';
import { FIRST_PROCESSORS, parseProcessors } from './transformer-form';
import {
  draftsFromProcessors,
  emptyProcessorDraft,
  PROCESSOR_DEFINITIONS,
  processorErrors,
  processorsFormError,
  type ProcessorDraft,
  toProcessor,
} from './transformer-processors';

const EDITOR_HEIGHT = 240;
const TEST_ROWS = 4;
const FORM_LABELS = Object.values(PROCESSOR_DEFINITIONS)
  .map((definition) => definition.label)
  .join(', ');
const NOT_IN_FORM = `The form covers ${FORM_LABELS}. Edit other processors as JSON.`;

type EditMode = 'form' | 'json';

interface EditTransformerModalProps {
  logGroupName: string;
  transformer: Transformer | null;
  onDismiss: () => void;
}

function messagesOf(text: string): string[] {
  return text.split('\n').filter((line) => line.trim().length > 0);
}

/**
 * Built without a capture. The processors are edited with a form per processor, as in the
 * console, or as the JSON PutTransformer takes; processors the form doesn't cover need JSON.
 */
export function EditTransformerModal({
  logGroupName,
  transformer,
  onDismiss,
}: EditTransformerModalProps) {
  const { notify } = useNotifications();
  const save = useSaveTransformer(logGroupName);
  const { state, hasChanged, reloadAfter } = useLoadedState(
    logSettingsQueryKeys.transformer(logGroupName),
    transformer,
  );
  // What the user edits stays when the transformer changes elsewhere
  const [processors] = useState(transformer?.processors ?? null);
  const [initialDrafts] = useState(() =>
    processors ? draftsFromProcessors(processors) : [emptyProcessorDraft('parseJSON')],
  );
  const [mode, setMode] = useState<EditMode>(initialDrafts ? 'form' : 'json');
  const [drafts, setDrafts] = useState<ProcessorDraft[]>(initialDrafts ?? []);
  const [draftErrors, setDraftErrors] = useState<Record<number, string>>({});
  const [text, setText] = useState(() => JSON.stringify(processors ?? [], null, 2));
  const [editorError, setEditorError] = useState<string | undefined>(
    initialDrafts ? undefined : NOT_IN_FORM,
  );
  const [formError, setFormError] = useState<string | undefined>();
  const [testMessages, setTestMessages] = useState('');
  const [testError, setTestError] = useState<string | undefined>();
  const test = useMutation<TransformedEvent[], ApiError, TransformerProcessor[]>({
    mutationFn: (parsed) => logSettingsApi.testTransformer(parsed, messagesOf(testMessages)),
  });

  function parsedOrError(): TransformerProcessor[] | undefined {
    if (mode === 'form') {
      const errors = processorErrors(drafts);
      const listError = processorsFormError(drafts);
      setDraftErrors(errors);
      setEditorError(listError);
      if (listError || Object.keys(errors).length > 0) return undefined;
      return drafts.map(toProcessor);
    }
    const parsed = parseProcessors(text);
    setEditorError(parsed.error);
    return parsed.processors;
  }

  // A test result or error describes the processors it ran, so it goes when they change
  function changeDrafts(next: ProcessorDraft[]): void {
    setDrafts(next);
    test.reset();
  }

  function changeText(next: string): void {
    setText(next);
    test.reset();
  }

  function changeMode(next: EditMode): void {
    if (next === 'json') {
      setText(JSON.stringify(drafts.map(toProcessor), null, 2));
      setEditorError(undefined);
      setMode('json');
      return;
    }
    const parsed = parseProcessors(text);
    if (!parsed.processors) {
      setEditorError(parsed.error);
      return;
    }
    const fromJson = draftsFromProcessors(parsed.processors);
    if (!fromJson) {
      setEditorError(NOT_IN_FORM);
      return;
    }
    setDrafts(fromJson);
    setDraftErrors({});
    setEditorError(undefined);
    setMode('form');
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
    const loaded = state?.processors ?? null;
    if (isSameValue(parsed, loaded)) {
      onDismiss();
      return;
    }
    save.mutate(
      { processors: parsed, loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `The transformer of ${logGroupName} was saved.` });
          onDismiss();
        },
        onError: (error) => {
          if (!reloadAfter(error)) setFormError(error.message);
        },
      },
    );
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
          <SegmentedControl
            label="Edit processors with"
            selectedId={mode}
            options={[
              { id: 'form', text: 'Form' },
              { id: 'json', text: 'JSON' },
            ]}
            onChange={({ detail }) => changeMode(detail.selectedId as EditMode)}
          />
          <FormField
            label="Processors"
            description={`The processors run in order on each ingested event. The first one is a parser: ${FIRST_PROCESSORS.join(', ')}.`}
            errorText={editorError}
          >
            {mode === 'form' ? (
              <ProcessorFormEditor drafts={drafts} errors={draftErrors} onChange={changeDrafts} />
            ) : (
              <JsonEditor
                value={text}
                ariaLabel="Processors"
                height={EDITOR_HEIGHT}
                onChange={changeText}
              />
            )}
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
          {hasChanged && (
            <ChangedElsewhereAlert setting="The transformer">
              {state
                ? 'Saving again replaces the processors that are stored now.'
                : 'The transformer was deleted. Saving again creates it with these processors.'}
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </Modal>
  );
}
