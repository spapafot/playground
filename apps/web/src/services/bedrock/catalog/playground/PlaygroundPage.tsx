import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import PromptInput from '@cloudscape-design/components/prompt-input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { Fragment, type ReactNode, useId, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useModelOptions } from '../../bedrock-queries';
import type { ModelSelection } from '../../components/model-selection';
import { ModelSelectorModal } from '../../components/ModelSelectorModal';
import { useClickPause } from '../../components/use-click-pause';
import { hasTextOutput } from '../catalog-format';
import { PLAYGROUND_MODEL_PARAM } from '../catalog-paths';
import { ChatPane } from './ChatPane';
import {
  AudioModalityIcon,
  ImageModalityIcon,
  TextModalityIcon,
  VideoModalityIcon,
} from './playground-icons';
import type { PlaygroundChat } from './playground-chat';
import { selectionForModelId } from './playground-model';
import { hasSettingsErrors, validatePlaygroundSettings } from './playground-settings';
import {
  FIRST_CHAT_ID,
  MAX_COMPARED_CHATS,
  MIN_COMPARED_CHATS,
  usePlaygroundChats,
} from './use-playground-chats';
import './playground.css';

export const PROMPT_PLACEHOLDER =
  'Write a prompt. Press Shift + Enter to add a new line. Press Enter to generate a response.';
const PROMPT_ROWS = { minRows: 2, maxRows: 10 };
const EXPANDED_PROMPT_ROWS = { minRows: 12, maxRows: 24 };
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
      and is cut to the maximum length or at a stop sequence. The emulator estimates the token
      counts in the same way for every model.
    </Alert>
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
 * The console's Playground in Chat mode: a model chosen with "Select model" (or ?modelId=), a
 * chat that streams each reply, and the inference configurations. Compare mode sends one prompt
 * to two or three models. Build, file attachments and prompt optimization are left out.
 */
export function PlaygroundPage() {
  const modeLabelId = useId();
  const [searchParams] = useSearchParams();
  const requestedModelId = searchParams.get(PLAYGROUND_MODEL_PARAM);
  const { data: modelOptions, error: optionsError, refetch } = useModelOptions();
  const playground = usePlaygroundChats();
  const { chats, isComparing, isRunning } = playground;
  const [selectingChatId, setSelectingChatId] = useState<number | null>(null);
  const [isPromptExpanded, setPromptExpanded] = useState(false);
  const [prompt, setPrompt] = useState('');
  // Run and Stop share one place. The button stays enabled, or it would lose the keyboard focus
  const isClickPaused = useClickPause(isRunning);

  const requestedSelection = useMemo(
    () =>
      requestedModelId && modelOptions ? selectionForModelId(requestedModelId, modelOptions) : null,
    [requestedModelId, modelOptions],
  );
  const isUnknownRequest =
    requestedModelId !== null && modelOptions !== undefined && requestedSelection === null;

  function selectionOf({ id, selection }: PlaygroundChat): ModelSelection | null {
    return selection ?? (id === FIRST_CHAT_ID ? requestedSelection : null);
  }

  const readyChats = chats.flatMap((chat) => {
    const selection = selectionOf(chat);
    return selection ? [{ chat, selection }] : [];
  });
  // Run stays enabled with an empty prompt, like the console's; run() then does nothing
  const isRunEnabled =
    readyChats.length > 0 &&
    !isRunning &&
    !readyChats.some(({ chat }) => hasSettingsErrors(validatePlaygroundSettings(chat.settings)));

  async function run(): Promise<void> {
    if (!isRunEnabled || prompt.trim() === '') return;
    setPrompt('');
    const hasReplies = await Promise.all(
      readyChats.map(({ chat, selection }) => playground.run(chat, selection, prompt)),
    );
    // Nothing came back, so the prompt is offered again, to be changed or run once more
    if (!hasReplies.includes(true)) setPrompt((current) => current || prompt);
  }

  const [firstChat] = chats;
  const isModelChosen = isComparing || (firstChat !== undefined && selectionOf(firstChat) !== null);

  const selector = selectingChatId !== null && (
    <ModelSelectorModal
      visible
      filterModel={hasTextOutput}
      onDismiss={() => setSelectingChatId(null)}
      onApply={(selection) => {
        playground.changeChat(selectingChatId, { selection });
        setSelectingChatId(null);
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
      {isUnknownRequest && !isModelChosen && (
        <Alert type="warning" header="Model not available">
          The model {requestedModelId} is not in the model catalog or does not generate text.
        </Alert>
      )}
    </SpaceBetween>
  );

  if (!isModelChosen) {
    return (
      <SpaceBetween size="l">
        <h1 className="bedrock-visually-hidden">Playground</h1>
        {alerts}
        <EmptyPlayground onSelectModel={() => setSelectingChatId(firstChat?.id ?? FIRST_CHAT_ID)} />
        {selector}
      </SpaceBetween>
    );
  }

  const promptRows = isPromptExpanded ? EXPANDED_PROMPT_ROWS : PROMPT_ROWS;
  const promptInput = (
    <PromptInput
      value={prompt}
      placeholder={PROMPT_PLACEHOLDER}
      ariaLabel={PROMPT_PLACEHOLDER}
      minRows={promptRows.minRows}
      maxRows={promptRows.maxRows}
      onChange={({ detail }) => setPrompt(detail.value)}
      onAction={() => void run()}
      secondaryActions={
        <Button
          variant="icon"
          iconName={isPromptExpanded ? 'shrink' : 'expand'}
          ariaLabel={isPromptExpanded ? 'Collapse' : 'Expand'}
          onClick={() => setPromptExpanded((isExpanded) => !isExpanded)}
        />
      }
      customPrimaryAction={
        isRunning ? (
          <Button
            iconName="status-stopped"
            onClick={() => {
              if (!isClickPaused) playground.stop();
            }}
          >
            Stop
          </Button>
        ) : (
          <Button
            variant="primary"
            iconName="caret-right-filled"
            disabled={!isRunEnabled}
            onClick={() => {
              if (!isClickPaused) void run();
            }}
          >
            Run
          </Button>
        )
      }
    />
  );

  function pane(chat: PlaygroundChat, children?: ReactNode) {
    return (
      <ChatPane
        chat={chat}
        selection={selectionOf(chat)}
        isCompared={isComparing}
        onChange={(change) => playground.changeChat(chat.id, change)}
        onSelectModel={() => setSelectingChatId(chat.id)}
        onRemove={
          chats.length > MIN_COMPARED_CHATS ? () => playground.removeChat(chat.id) : undefined
        }
      >
        {children}
      </ChatPane>
    );
  }

  return (
    <div className="bedrock-playground">
      <h1 className="bedrock-visually-hidden">Playground</h1>
      {alerts}
      <div className="bedrock-playground__container">
        <Container fitHeight>
          <div className="bedrock-playground__layout">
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
              <div className="bedrock-playground__spacer" />
              {isComparing && (
                <Button
                  iconName="add-plus"
                  disabled={isRunning || chats.length >= MAX_COMPARED_CHATS}
                  onClick={playground.addChat}
                >
                  Add model
                </Button>
              )}
              <Toggle
                checked={isComparing}
                disabled={isRunning}
                onChange={({ detail }) => playground.setComparing(detail.checked)}
              >
                Compare mode
              </Toggle>
            </div>
            {isComparing ? (
              <>
                <div className="bedrock-playground__compared">
                  {chats.map((chat, index) => (
                    <section key={chat.id} aria-label={`Model ${index + 1}`}>
                      {pane(chat)}
                    </section>
                  ))}
                </div>
                {promptInput}
              </>
            ) : (
              chats.map((chat) => <Fragment key={chat.id}>{pane(chat, promptInput)}</Fragment>)
            )}
          </div>
        </Container>
      </div>
      {selector}
    </div>
  );
}
