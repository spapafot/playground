import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import Popover from '@cloudscape-design/components/popover';
import PromptInput from '@cloudscape-design/components/prompt-input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useId, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useModelOptions } from '../../bedrock-queries';
import { type ModelSelection } from '../../components/model-selection';
import { ModelSelectorModal } from '../../components/ModelSelectorModal';
import { formatCount, formatLatency, hasTextOutput } from '../catalog-format';
import { PLAYGROUND_MODEL_PARAM } from '../catalog-paths';
import { useConverse } from '../catalog-queries';
import type { ChatMessage, ConverseReply } from '../catalog-types';
import { type ChatEntry, ChatTranscript, transcriptText } from './ChatTranscript';
import {
  AudioModalityIcon,
  ClearChatIcon,
  ImageModalityIcon,
  TextModalityIcon,
  VideoModalityIcon,
} from './playground-icons';
import { selectionForModelId } from './playground-model';
import {
  DEFAULT_PLAYGROUND_SETTINGS,
  hasSettingsErrors,
  type PlaygroundSettingsForm,
  toInferenceSettings,
  validatePlaygroundSettings,
} from './playground-settings';
import { PlaygroundSettings } from './PlaygroundSettings';
import './playground.css';

export const PROMPT_PLACEHOLDER =
  'Write a prompt. Press Shift + Enter to add a new line. Press Enter to generate a response.';
const PROMPT_ROWS = { minRows: 2, maxRows: 10 };
const EXPANDED_PROMPT_ROWS = { minRows: 12, maxRows: 24 };
/** The console's value for a metric before the first response. */
const NO_METRIC = '---';
const CHAT_MODE: SelectProps.Option = { value: 'chat', label: 'Chat' };

const MODALITY_TILES = [
  { label: 'Text', Icon: TextModalityIcon },
  { label: 'Audio', Icon: AudioModalityIcon },
  { label: 'Image', Icon: ImageModalityIcon },
  { label: 'Video', Icon: VideoModalityIcon },
];

function EmulatorNotice() {
  return (
    <Alert type="info" header="No model runs in the emulator">
      Every reply starts with the fixed text &quot;No language model runs in this emulator.&quot;
      and is cut to the maximum length or at a stop sequence. The token counts and the stop reason
      are real.
    </Alert>
  );
}

function toMessages(entries: readonly ChatEntry[]): ChatMessage[] {
  return entries.map((entry) =>
    entry.role === 'user'
      ? { role: 'user', text: entry.text }
      : { role: 'assistant', text: entry.reply.text },
  );
}

function lastReply(entries: readonly ChatEntry[]): ConverseReply | null {
  const replies = entries.flatMap((entry) => (entry.role === 'assistant' ? [entry.reply] : []));
  return replies.at(-1) ?? null;
}

interface MetricProps {
  label: string;
  help: string;
  value: string | null;
}

/** One of the "Input", "Output" and "Latency" readings of the last response. */
function Metric({ label, help, value }: MetricProps) {
  return (
    <div className="bedrock-playground__metric">
      <Popover triggerType="text" size="small" dismissButton={false} content={help}>
        {label}
      </Popover>
      : <span>{value ?? NO_METRIC}</span>
    </div>
  );
}

function ModelMetrics({ reply }: { reply: ConverseReply | null }) {
  return (
    <div className="bedrock-playground__metrics">
      <Metric
        label="Input"
        help="The number of input tokens of the last response."
        value={reply ? formatCount(reply.inputTokens) : null}
      />
      <Metric
        label="Output"
        help="The number of tokens the model generated in the last response."
        value={reply ? formatCount(reply.outputTokens) : null}
      />
      <Metric
        label="Latency"
        help="The time the model took to return the last response."
        value={reply ? formatLatency(reply.latencyMs) : null}
      />
    </div>
  );
}

function EmptyPlayground({ onSelectModel }: { onSelectModel: () => void }) {
  return (
    <Container>
      <div className="bedrock-playground-empty">
        <div className="bedrock-playground-empty__tiles">
          {MODALITY_TILES.map(({ label, Icon }) => (
            <div key={label} className="bedrock-playground-empty__tile" title={label}>
              <Icon />
            </div>
          ))}
        </div>
        <Box variant="h2" textAlign="center">
          Select a model to get started
        </Box>
        <Box variant="p" textAlign="center">
          You can configure model parameters and generate content with AI.
        </Box>
        <Button variant="primary" onClick={onSelectModel}>
          Select model
        </Button>
      </div>
    </Container>
  );
}

/**
 * The console's Playground in Chat mode: a model chosen with "Select model" (or ?modelId=),
 * a chat sent with Converse and the inference configurations. Compare mode, Build, file
 * attachments and prompt optimization are left out.
 */
export function PlaygroundPage() {
  const modeLabelId = useId();
  const [searchParams] = useSearchParams();
  const requestedModelId = searchParams.get(PLAYGROUND_MODEL_PARAM);
  const { data: modelOptions, error: optionsError, refetch } = useModelOptions();
  const [chosenSelection, setChosenSelection] = useState<ModelSelection | null>(null);
  const [isSelectorOpen, setSelectorOpen] = useState(false);
  const [isConfigurationOpen, setConfigurationOpen] = useState(false);
  const [isPromptExpanded, setPromptExpanded] = useState(false);
  const [settings, setSettings] = useState<PlaygroundSettingsForm>(DEFAULT_PLAYGROUND_SETTINGS);
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [prompt, setPrompt] = useState('');
  const [runError, setRunError] = useState<ApiError | null>(null);
  const nextEntryId = useRef(0);
  const converse = useConverse();

  const requestedSelection = useMemo(
    () =>
      requestedModelId && modelOptions ? selectionForModelId(requestedModelId, modelOptions) : null,
    [requestedModelId, modelOptions],
  );
  const selection = chosenSelection ?? requestedSelection;
  const isUnknownRequest =
    requestedModelId !== null && modelOptions !== undefined && requestedSelection === null;
  const settingsErrors = validatePlaygroundSettings(settings);
  // Run stays enabled with an empty prompt, like the console's; run() then does nothing
  const isRunEnabled =
    selection !== null && !converse.isPending && !hasSettingsErrors(settingsErrors);
  const canRun = isRunEnabled && prompt.trim() !== '';
  const isChatEmpty = entries.length === 0;

  function takeEntryId(): number {
    nextEntryId.current += 1;
    return nextEntryId.current;
  }

  function run(): void {
    if (!selection || !canRun) return;
    const userEntry: ChatEntry = { id: takeEntryId(), role: 'user', text: prompt };
    const conversation = [...entries, userEntry];
    const modelName = selection.model.modelName;
    setEntries(conversation);
    setPrompt('');
    setRunError(null);
    converse.mutate(
      {
        modelId: selection.invocationId,
        system: settings.systemPrompt.trim() ? settings.systemPrompt : undefined,
        messages: toMessages(conversation),
        inferenceConfig: toInferenceSettings(settings),
      },
      {
        onSuccess: (reply) =>
          setEntries((current) => [
            ...current,
            { id: takeEntryId(), role: 'assistant', modelName, reply },
          ]),
        // The failed prompt leaves the chat and goes back into the input, so it can be re-run
        onError: (error) => {
          setEntries((current) => current.filter((entry) => entry.id !== userEntry.id));
          setPrompt(userEntry.text);
          setRunError(error);
        },
      },
    );
  }

  function clearChat(): void {
    setEntries([]);
    setRunError(null);
  }

  const selector = isSelectorOpen && (
    <ModelSelectorModal
      visible
      filterModel={hasTextOutput}
      onDismiss={() => setSelectorOpen(false)}
      onApply={(nextSelection) => {
        setChosenSelection(nextSelection);
        setSelectorOpen(false);
      }}
    />
  );

  const alerts = (
    <SpaceBetween size="l">
      <EmulatorNotice />
      {optionsError && (
        <ResourceErrorAlert
          error={optionsError}
          resourceLabel="models"
          onRetry={() => void refetch()}
        />
      )}
      {isUnknownRequest && !chosenSelection && (
        <Alert type="warning" header="Model not available">
          The model {requestedModelId} is not in the model catalog or does not generate text.
        </Alert>
      )}
    </SpaceBetween>
  );

  if (!selection) {
    return (
      <SpaceBetween size="l">
        <h1 className="bedrock-visually-hidden">Playground</h1>
        {alerts}
        <EmptyPlayground onSelectModel={() => setSelectorOpen(true)} />
        {selector}
      </SpaceBetween>
    );
  }

  const promptRows = isPromptExpanded ? EXPANDED_PROMPT_ROWS : PROMPT_ROWS;

  return (
    <SpaceBetween size="l">
      <h1 className="bedrock-visually-hidden">Playground</h1>
      {alerts}
      <Container>
        <div className="bedrock-playground__mode-bar">
          <span id={modeLabelId} className="bedrock-playground__mode-label">
            Mode
          </span>
          <div className="bedrock-playground__mode-select">
            <Select
              selectedOption={CHAT_MODE}
              options={[CHAT_MODE]}
              ariaLabelledby={modeLabelId}
              onChange={() => undefined}
            />
          </div>
        </div>
        <div className="bedrock-playground__control-bar">
          <Button
            variant="icon"
            iconName="sliders"
            ariaLabel={isConfigurationOpen ? 'Close configurations' : 'Open configurations'}
            ariaExpanded={isConfigurationOpen}
            onClick={() => setConfigurationOpen((isOpen) => !isOpen)}
          />
          <h2 className="bedrock-playground__model-name">{selection.model.modelName}</h2>
          <div className="bedrock-playground__spacer" />
          <ModelMetrics reply={lastReply(entries)} />
          <div
            role="toolbar"
            aria-label="Control bar buttons"
            className="bedrock-playground__tools"
          >
            <Button
              variant="icon"
              iconSvg={<ClearChatIcon />}
              ariaLabel="Clear"
              disabled={isChatEmpty || converse.isPending}
              onClick={clearChat}
            />
            <CopyToClipboard
              variant="icon"
              textToCopy={transcriptText(entries)}
              copyButtonAriaLabel="Copy playground chat/text"
              copySuccessText="Chat copied"
              copyErrorText="Chat failed to copy"
              disabled={isChatEmpty}
            />
          </div>
        </div>
        <div
          className={
            isConfigurationOpen
              ? 'bedrock-playground__body bedrock-playground__body--with-configurations'
              : 'bedrock-playground__body'
          }
        >
          <div className="bedrock-playground__conversation">
            <div className="bedrock-playground__chat">
              <ChatTranscript
                entries={entries}
                isRunning={converse.isPending}
                runError={runError}
              />
            </div>
            <PromptInput
              value={prompt}
              placeholder={PROMPT_PLACEHOLDER}
              ariaLabel={PROMPT_PLACEHOLDER}
              minRows={promptRows.minRows}
              maxRows={promptRows.maxRows}
              onChange={({ detail }) => setPrompt(detail.value)}
              onAction={run}
              secondaryActions={
                <Button
                  variant="icon"
                  iconName={isPromptExpanded ? 'shrink' : 'expand'}
                  ariaLabel={isPromptExpanded ? 'Collapse' : 'Expand'}
                  onClick={() => setPromptExpanded((isExpanded) => !isExpanded)}
                />
              }
              customPrimaryAction={
                <Button
                  variant="primary"
                  iconName="caret-right-filled"
                  disabled={!isRunEnabled}
                  loading={converse.isPending}
                  onClick={run}
                >
                  Run
                </Button>
              }
            />
          </div>
          {isConfigurationOpen && (
            <PlaygroundSettings
              selection={selection}
              form={settings}
              errors={settingsErrors}
              isRunning={converse.isPending}
              onChange={setSettings}
              onChangeModel={() => setSelectorOpen(true)}
            />
          )}
        </div>
      </Container>
      {selector}
    </SpaceBetween>
  );
}
